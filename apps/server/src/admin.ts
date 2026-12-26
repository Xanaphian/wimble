import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from './config.ts';
import { one, pool, rows } from './db.ts';
import { HttpError } from './errors.ts';
import { photoDecisions, reviewPhotos, waitingPhotos } from './review.ts';
import { closeAccount, reasonId, reopenAccount } from './safety.ts';
import { decideSelfie, privateFile, resolveClaim } from './verify.ts';

const sha = (value: string) => createHash('sha256').update(value).digest();
const FACES = (user: string) => `(select coalesce(json_agg('/photos/' || p.file order by p.position), '[]') from photos p where p.user_id = ${user})`;

/** Şikâyet, itiraz, selfie ve fotoğraf başvurularına bir insanın baktığı sayfa: /yonetim */
export function adminRoutes(app: FastifyInstance) {
  if (!config.adminKey) return;
  app.get('/yonetim', async (_request, reply) =>
    reply.type('text/html').header('cache-control', 'no-store').send(await readFile(new URL('./admin.html', import.meta.url), 'utf8')));

  app.register(async (admin) => {
    admin.addHook('onRequest', async (request) => {
      if (!timingSafeEqual(sha(decodeURIComponent(String(request.headers['x-yonetim'] ?? ''))), sha(config.adminKey))) throw new HttpError(401, 'Anahtar yanlış.');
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
           b.closed_at is not null as closed, (select count(*) from reports x where x.reported_id = r.reported_id) as total
         from reports r left join users a on a.id = r.reporter_id left join users b on b.id = r.reported_id
         where r.resolved_at is null order by r.created_at limit 50`),
      appeals: await rows(
        pool,
        `select a.id, a.body, a.created_at as at, u.name, u.closed_reason as reason, u.closed_at, ${FACES('u.id')} as photos,
           (select coalesce(json_agg(json_build_object('reason', r.reason, 'note', r.note, 'evidence', r.evidence) order by r.created_at), '[]') from reports r where r.reported_id = u.id) as reports
         from appeals a join users u on u.id = a.user_id where a.decided_at is null order by a.created_at limit 50`),
      selfies: await rows(
        pool,
        `select s.user_id as id, s.file, s.pose, s.created_at as at, u.name, ${FACES('u.id')} as photos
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
      return reply.type('image/jpeg').header('cache-control', 'no-store').send(createReadStream(privateFile(request.params.file)));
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

    admin.post<Id>('/yonetim/itiraz/:id', async (request) => {
      const accept = yes(request.body);
      const appeal = await one<{ user_id: string }>(
        pool, 'update appeals set decided_at = now(), accepted = $2 where id = $1 and decided_at is null returning user_id', [request.params.id, accept]);
      if (!appeal) throw new HttpError(404, 'Bu itiraz sonuçlanmış.');
      if (accept) await reopenAccount(appeal.user_id);
      return { ok: true };
    });

    admin.post<Id>('/yonetim/selfie/:id', async (request) => {
      await decideSelfie(request.params.id, yes(request.body));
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
