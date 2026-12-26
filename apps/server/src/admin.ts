import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { config } from './config.ts';
import { one, pool, rows } from './db.ts';
import { HttpError } from './errors.ts';
import { photoDecisions, reviewPhotos, waitingPhotos } from './review.ts';
import { closeAccount, reasonId, reopenAccount } from './safety.ts';
import { decideSelfie, privateFile, resolveClaim } from './verify.ts';

const sha = (value: string) => createHash('sha256').update(value).digest();
function keyOf(request: FastifyRequest): string {
  try {
    return decodeURIComponent(String(request.headers['x-yonetim'] ?? ''));
  } catch {
    return '';
  }
}
const FACES = (user: string) => `(select coalesce(json_agg('/photos/' || p.file order by p.position), '[]') from photos p where p.user_id = ${user})`;

/**
 * Kimse şikâyet etmeden göze batan hesaplar. Yalnızca davranışa ve fotoğrafın parmak izine bakılır, mesajlar okunmaz.
 * Hiçbir hesap kendiliğinden kapanmaz ya da gizlenmez; liste bir insanın bakması içindir.
 */
const suspects = () => rows(
  pool,
  `with signs as (
     select p.user_id as id, 'twin' as sign, 3 as weight from photos p join photos q on q.fingerprint = p.fingerprint and q.user_id <> p.user_id
       and p.rejected_for is null and q.rejected_for is null -- Kaldırılmış fotoğrafa zaten bakılmıştır.
     union select blocked_id, 'blocked', 2 from blocks where created_at > now() - interval '30 days' group by blocked_id having count(*) >= 3
     union select reported_id, 'reported', 3 from reports where resolved_at is null and reported_id is not null group by reported_id having count(distinct reporter_id) >= 2
     union select user_id, 'everyone', 1 from user_stats where weekly >= 200 and like_rate >= 0.95)
   select u.id, u.name, ${FACES('u.id')} as photos, array_agg(s.sign order by s.weight desc) as signs, u.created_at as at
   from signs s join users u on u.id = s.id
   where u.closed_at is null and (u.checked_at is null or u.checked_at < now() - interval '30 days')
   group by u.id order by sum(s.weight) desc, u.created_at desc limit 50`);

/** Algoritmanın karnesi, bu hafta ve önceki hafta. Asıl ölçü iki tarafın da yazdığı sohbetlerdir. */
const weeks = () => rows(
  pool,
  `select w, (select count(*) from swipes where source = 'swipe' and created_at between lo and hi) as swipes,
     (select count(*) from swipes where source = 'swipe' and kind <> 'pass' and created_at between lo and hi) as likes,
     (select count(*) from matches where created_at between lo and hi) as matches,
     (select count(*) from matches m where created_at between lo and hi and (select count(distinct sender_id) from messages x where x.match_id = m.id) = 2) as talks,
     (select count(*) from users u where onboarded and last_active_at >= lo and created_at < hi and not exists (
        select 1 from swipes s where s.to_id = u.id and s.created_at between lo and hi)) as unseen,
     (select count(*) from daily_pairs d where d.day between lo::date and hi::date) as pairs,
     (select count(*) from daily_pairs d join matches m on m.a = d.a and m.b = d.b where d.day between lo::date and hi::date) as pair_matches
   from generate_series(0, 1) w, lateral (select now() - make_interval(days => 7 * w + 7) as lo, now() - make_interval(days => 7 * w) as hi) t order by w`);

/** Şikâyet, itiraz, selfie ve fotoğraf başvurularına bir insanın baktığı sayfa: /yonetim */
export function adminRoutes(app: FastifyInstance) {
  if (!config.adminKey) return;
  app.get('/yonetim', async (_request, reply) =>
    reply.type('text/html').header('cache-control', 'no-store').send(await readFile(new URL('./admin.html', import.meta.url), 'utf8')));

  app.register(async (admin) => {
    // onRequest değil: orada hız sınırından önce çalışır ve anahtar sınırsız denenebilirdi.
    admin.addHook('preParsing', async (request) => {
      if (!timingSafeEqual(sha(keyOf(request)), sha(config.adminKey))) throw new HttpError(401, 'Anahtar yanlış.');
    });
    const limited = { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } };
    type Id = { Params: { id: string } };
    const yes = (body: unknown) => z.object({ accept: z.boolean() }).parse(body).accept;

    admin.get('/yonetim/isler', limited, async () => ({
      photos: await waitingPhotos(),
      reports: await rows(
        pool,
        `select r.id, r.reason, r.note, r.created_at as at, r.evidence, a.name as reporter, r.reported_id as user_id, b.name, ${FACES('r.reported_id')} as photos,
           (select coalesce(json_agg(json_build_object('id', p.id, 'url', '/photos/' || p.file, 'shown', true) order by p.position), '[]') from photos p where p.user_id = b.id and p.shown) as shown,
           '/tanitim/' || b.intro_file as intro, b.closed_at is not null as closed, (select count(*) from reports x where x.reported_id = r.reported_id) as total
         from reports r left join users a on a.id = r.reporter_id left join users b on b.id = r.reported_id
         where r.resolved_at is null
         -- Önce çocuk güvenliği, sonra birden çok kişinin şikâyet ettiği hesaplar.
         order by (r.reason = 'underage') desc,
           (select count(distinct x.reporter_id) from reports x where x.reported_id = r.reported_id and x.resolved_at is null) desc, r.created_at limit 50`),
      suspects: await suspects(),
      weeks: await weeks(),
      appeals: await rows(
        pool,
        `select a.id, a.body, a.created_at as at, '/tanitim/' || u.intro_file as intro, u.name, u.closed_reason as reason, u.closed_at, ${FACES('u.id')} as photos,
           (select coalesce(json_agg(json_build_object('reason', r.reason, 'note', r.note, 'evidence', r.evidence) order by r.created_at), '[]') from reports r where r.reported_id = u.id) as reports
         from appeals a join users u on u.id = a.user_id where a.decided_at is null order by a.created_at limit 50`),
      selfies: await rows(
        pool,
        `select s.user_id as id, s.file, s.pose, s.created_at as at, u.name, u.gender, ${FACES('u.id')} as photos
         from selfies s join users u on u.id = s.user_id where s.rejected_at is null order by s.created_at limit 50`),
      claims: await rows(
        pool,
        `select c.id, c.contact, c.detail, c.file, c.created_at as at,
           (select coalesce(json_agg(json_build_object('id', u.id, 'name', u.name, 'photo', '/photos/' || p.file) order by bit_count(p.fingerprint # c.fingerprint)), '[]')
            from photos p join users u on u.id = p.user_id where bit_count(p.fingerprint # c.fingerprint) <= 10 and u.closed_at is null) as people
         from photo_claims c where c.resolved_at is null order by c.created_at limit 50`),
    }));

    admin.get<{ Params: { file: string } }>('/yonetim/dosya/:file', async (request, reply) => {
      if (!/^[\w-]+\.jpg$/.test(request.params.file)) throw new HttpError(404, 'Dosya yok.');
      const path = privateFile(request.params.file);
      if (!(await stat(path).catch(() => null))) throw new HttpError(404, 'Dosya yok.');
      return reply.type('image/jpeg').header('cache-control', 'no-store').send(createReadStream(path));
    });

    admin.post('/yonetim/fotograflar', async (request) => {
      await reviewPhotos(photoDecisions.parse(request.body).photos);
      return { ok: true };
    });

    /** Şikâyet beklemeden: fotoğrafı incelerken fark edilen sahte ya da küçük yaştaki hesap. */
    admin.post<Id>('/yonetim/hesap/:id', async (request) => {
      await closeAccount(request.params.id, z.object({ rule: reasonId }).parse(request.body).rule);
      return { ok: true };
    });

    /** Kapatılırsa kişinin bekleyen bütün şikâyetleri birlikte sonuçlanır. */
    admin.post<Id>('/yonetim/sikayet/:id', async (request) => {
      const { close, rule } = z.object({ close: z.boolean(), rule: reasonId.optional() }).parse(request.body);
      const report = await one<{ reported_id: string | null; reason: string }>(pool, 'select reported_id, reason from reports where id = $1 and resolved_at is null', [request.params.id]);
      if (!report) throw new HttpError(404, 'Bu şikâyet sonuçlanmış.');
      if (close && report.reported_id) {
        await closeAccount(report.reported_id, rule ?? reasonId.parse(report.reason));
        await pool.query(`update reports set resolved_at = now(), outcome = 'closed' where reported_id = $1 and resolved_at is null`, [report.reported_id]);
      } else {
        await pool.query(`update reports set resolved_at = now(), outcome = 'dismissed' where id = $1`, [request.params.id]);
      }
      return { ok: true };
    });

    admin.post<Id>('/yonetim/supheli/:id', async (request) => {
      const { close, rule } = z.object({ close: z.boolean(), rule: reasonId.default('fake') }).parse(request.body);
      if (close) await closeAccount(request.params.id, rule);
      else await pool.query('update users set checked_at = now() where id = $1', [request.params.id]);
      return { ok: true };
    });

    admin.post<Id>('/yonetim/itiraz/:id', async (request) => {
      const accept = yes(request.body);
      const appeal = await one<{ user_id: string }>(
        pool, 'update appeals set decided_at = now(), accepted = $2 where id = $1 and decided_at is null returning user_id', [request.params.id, accept]);
      if (!appeal) throw new HttpError(404, 'Bu itiraz sonuçlanmış.');
      if (accept) await reopenAccount(appeal.user_id);
      return { ok: true };
    });

    admin.post<Id>('/yonetim/selfie/:id', async (request) => {
      const { accept, file } = z.object({ accept: z.boolean(), file: z.string().optional() }).parse(request.body);
      await decideSelfie(request.params.id, accept, file);
      return { ok: true };
    });

    admin.post<Id>('/yonetim/fotograf/:id', async (request) => {
      const { closeIds } = z.object({ closeIds: z.array(z.uuid()).max(50) }).parse(request.body);
      for (const id of closeIds) await closeAccount(id, 'fake');
      await resolveClaim(request.params.id);
      return { ok: true };
    });
  });
}
