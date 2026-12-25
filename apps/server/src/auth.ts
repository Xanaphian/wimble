import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { normalizePhone } from '@wimble/shared';
import { z } from 'zod';
import { one, pool } from './db.ts';
import { HttpError } from './errors.ts';
import { leaveCurrentRoom } from './rooms.ts';

const CODE_MINUTES = 5;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 30;
const CODES_PER_DAY = 10;
const SESSION_DAYS = 90;

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

/** Kodu kullanıcıya ulaştırır. SMS sağlayıcısı seçilince buraya bağlanır. */
export type SendCode = (phone: string, code: string) => Promise<void>;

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

export async function requireUser(request: FastifyRequest): Promise<void> {
  const userId = await userIdForToken(bearer(request));
  if (!userId) throw new HttpError(401, 'Oturumun kapanmış. Yeniden giriş yap.');
  request.userId = userId;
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
    // Tek sorguda: bekleme süresi ya da günlük sınır dolmadıysa satır dönmez.
    const saved = await one(
      pool,
      `insert into login_codes (phone, code_hash, expires_at)
       values ($1, $2, now() + make_interval(mins => $3))
       on conflict (phone) do update set
         code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now(),
         window_started_at = case when login_codes.window_started_at < now() - interval '1 day' then now() else login_codes.window_started_at end,
         sent_in_window = case when login_codes.window_started_at < now() - interval '1 day' then 1 else login_codes.sent_in_window + 1 end
       where login_codes.sent_at < now() - make_interval(secs => $4)
         and (login_codes.sent_in_window < $5 or login_codes.window_started_at < now() - interval '1 day')
       returning phone`,
      [phone, sha(phone + code), CODE_MINUTES, RESEND_SECONDS, CODES_PER_DAY],
    );
    if (!saved) throw new HttpError(429, 'Az önce kod gönderdik. Biraz bekleyip yeniden dene.');
    await options.sendCode(phone, code);
    return options.revealCode ? { sent: true, devCode: code } : { sent: true };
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
    await pool.query('delete from sessions where token_hash = $1', [sha(bearer(request))]);
    return { ok: true };
  });
}
