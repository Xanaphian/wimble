import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { LIMITS, normalizePhone } from '@wimble/shared';
import { z } from 'zod';
import { one, pool } from './db.ts';
import { HttpError } from './errors.ts';
import { config } from './config.ts';
import { hub } from './hub.ts';
import { page } from './page.ts';
import { leaveCurrentRoom } from './rooms.ts';

const CODE_MINUTES = 5;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 30;
const SESSION_DAYS = 90;

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

/**
 * Kodu kullanıcıya ulaştırır. SMS sağlayıcısı seçilince buraya bağlanır. Mesajın sonunda
 * `stopUrl` de gitmeli: kodu istemeyen kişi numarasını oradan Wimble'a kapatır.
 */
export type SendCode = (phone: string, code: string, stopUrl: string) => Promise<void>;

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await pool.query(
    'insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))',
    [sha(token), userId, SESSION_DAYS],
  );
  return token;
}

export async function userIdForToken(token: string): Promise<string | null> {
  const session = await one<{ user_id: string }>(
    pool,
    'select user_id from sessions where token_hash = $1 and expires_at > now()',
    [sha(token)],
  );
  return session?.user_id ?? null;
}

const bearer = (request: FastifyRequest) => request.headers.authorization?.replace(/^Bearer /, '') ?? '';
/** Oturumun veritabanındaki anahtarı. */
export const sessionKey = (token: string) => sha(token);
export const sessionOf = (request: FastifyRequest) => sessionKey(bearer(request));

/** Hesabı kapatılan kişi yalnızca nedenini görür, itiraz eder, çıkar ya da hesabını siler. */
const OPEN_TO_CLOSED = ['GET /me', 'DELETE /me', 'POST /me/appeal', 'POST /auth/logout'];

export async function requireUser(request: FastifyRequest): Promise<void> {
  const session = await one<{ user_id: string; closed: boolean }>(
    pool,
    `select s.user_id, u.closed_at is not null as closed from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`, [sha(bearer(request))]);
  if (!session) throw new HttpError(401, 'Oturumun kapanmış. Yeniden giriş yap.');
  if (session.closed && !OPEN_TO_CLOSED.includes(`${request.method} ${request.routeOptions.url}`)) throw new HttpError(403, 'Hesabın kapatıldı.');
  request.userId = session.user_id;
}

/** Süresi geçmiş oturum, kod ve doğrulama kayıtlarını siler. Numarasını kapatanın kaydı durur. */
export async function forgetSignIns(): Promise<void> {
  await pool.query('delete from sessions where expires_at < now()');
  await pool.query('delete from passkey_challenges where expires_at < now()');
  await pool.query(`delete from login_codes where stopped_at is null and sent_at < now() - interval '30 days'`);
}

function parsePhone(input: string): string {
  const phone = normalizePhone(input);
  if (!phone) throw new HttpError(400, 'Telefon numarasını 5XX XXX XX XX biçiminde yaz.');
  return phone;
}

export function authRoutes(app: FastifyInstance, options: { sendCode: SendCode; revealCode: boolean; authRateLimit?: number }) {
  const limited = { config: { rateLimit: { max: options.authRateLimit ?? 20, timeWindow: '1 minute' } } };

  app.post('/auth/code', limited, async (request) => {
    const phone = parsePhone(z.object({ phone: z.string() }).parse(request.body).phone);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const before = await one<{ stopped: boolean; full: boolean }>(
      pool,
      `select stopped_at is not null as stopped, sent_in_window >= $2 and window_started_at > now() - interval '1 day' as full
       from login_codes where phone = $1`, [phone, LIMITS.codesPerDay]);
    if (before?.stopped) throw new HttpError(403, 'Bu numara Wimble’a kapatılmış. Yeniden açmak için eski SMS’teki bağlantıya dokun.');
    if (before?.full) throw new HttpError(429, `Bir numaraya günde en fazla ${LIMITS.codesPerDay} kod gönderiyoruz. Yarın yeniden dene.`);
    // Tek sorguda: bekleme süresi ya da günlük sınır dolmadıysa satır dönmez.
    const saved = await one<{ stop_token: string }>(
      pool,
      `insert into login_codes (phone, code_hash, expires_at)
       values ($1, $2, now() + make_interval(mins => $3))
       on conflict (phone) do update set
         code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now(),
         window_started_at = case when login_codes.window_started_at < now() - interval '1 day' then now() else login_codes.window_started_at end,
         sent_in_window = case when login_codes.window_started_at < now() - interval '1 day' then 1 else login_codes.sent_in_window + 1 end
       where login_codes.stopped_at is null and login_codes.sent_at < now() - make_interval(secs => $4)
         and (login_codes.sent_in_window < $5 or login_codes.window_started_at < now() - interval '1 day')
       returning stop_token`,
      [phone, sha(phone + code), CODE_MINUTES, RESEND_SECONDS, LIMITS.codesPerDay],
    );
    if (!saved) throw new HttpError(429, 'Az önce kod gönderdik. Biraz bekleyip yeniden dene.');
    await options.sendCode(phone, code, `${config.publicUrl}/kapat/${saved.stop_token}`);
    return options.revealCode ? { sent: true, devCode: code } : { sent: true };
  });

  // SMS'teki bağlantı. Bağlantıyı önden açan önizleme robotları numarayı kapatmasın diye bir düğme ister.
  const phoneOf = (token: string) => one<{ phone: string; stopped: boolean }>(
    pool, 'select phone, stopped_at is not null as stopped from login_codes where stop_token = $1', [token]);
  type Token = { Params: { token: string } };
  app.get<Token>('/kapat/:token', limited, async (request, reply) => {
    const found = await phoneOf(request.params.token);
    if (!found) return reply.code(404).type('text/html').send(page('Bağlantı geçersiz', '<p>Bu bağlantı eskimiş. Son SMS’teki bağlantıyı dene.</p>'));
    const end = found.phone.slice(-2);
    return reply.type('text/html').send(found.stopped
      ? page('Numaran kapalı', `<p>Sonu ${end} ile biten numaraya Wimble kodu gönderilmiyor.</p><form method="post" action="?ac=1"><button>Yeniden aç</button></form>`)
      : page('Kod istemiyor musun?', `<p>Sonu ${end} ile biten numaraya bir daha Wimble kodu göndermeyiz. Bu numarayla giriş de yapılamaz.</p><form method="post"><button>Numaramı kapat</button></form>`));
  });
  // Ne istendiği adreste yazar: düğmeye iki kez basmak numarayı kapatıp yeniden açmasın.
  app.post<Token & { Querystring: { ac?: string } }>('/kapat/:token', limited, async (request, reply) => {
    await pool.query('update login_codes set stopped_at = case when $2 then null else coalesce(stopped_at, now()) end, expires_at = now() where stop_token = $1',
      [request.params.token, request.query.ac === '1']);
    return reply.redirect(`/kapat/${request.params.token}`, 303);
  });

  app.post('/auth/verify', limited, async (request) => {
    const body = z.object({ phone: z.string(), code: z.string().regex(/^\d{6}$/, 'Kod 6 haneli olmalı.') }).parse(request.body);
    const phone = parsePhone(body.phone);
    const attempt = await one<{ code_hash: string }>(
      pool,
      `update login_codes set attempts = attempts + 1
       where phone = $1 and expires_at > now() and attempts < $2 returning code_hash`,
      [phone, MAX_ATTEMPTS],
    );
    if (!attempt) throw new HttpError(400, 'Kodun süresi doldu. Yeni kod iste.');
    if (!timingSafeEqual(Buffer.from(attempt.code_hash), Buffer.from(sha(phone + body.code)))) {
      throw new HttpError(400, 'Kod yanlış. Kontrol edip yeniden dene.');
    }
    // Aynı kod iki kez kullanılamaz; günlük gönderim sayacı durur.
    const used = await one(pool, 'update login_codes set expires_at = now() where phone = $1 and code_hash = $2 and expires_at > now() returning phone', [phone, attempt.code_hash]);
    if (!used) throw new HttpError(400, 'Kodun süresi doldu. Yeni kod iste.');

    const user = await one<{ id: string }>(
      pool,
      'insert into users (phone) values ($1) on conflict (phone) do update set last_active_at = now() returning id',
      [phone],
    );
    return { token: await createSession(user!.id) };
  });

  app.post('/auth/logout', { preHandler: requireUser }, async (request) => {
    await leaveCurrentRoom(request.userId);
    const session = sessionOf(request);
    await pool.query('delete from sessions where token_hash = $1', [session]);
    hub.disconnect(request.userId, session);
    return { ok: true };
  });
}
