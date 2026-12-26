import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { REVEAL, type LikeItem, type Likes, type Reveals } from '@wimble/shared';
import { config } from './config.ts';
import { ANSWERED, one, pool, rows, SHOWS_FACE, transaction, type Db } from './db.ts';
import { HttpError } from './errors.ts';
import { loadCandidates } from './profiles.ts';
import { patchesOf, veil, type Patches } from './veil.ts';

type LikeRow = { ref: string; veil: string; from_id: string; kind: 'like' | 'super'; created_at: Date; file: string | null; open: boolean };

const STEP = REVEAL.everyHours * 3_600_000;

/**
 * Bana gelen, henüz yanıtlamadığım beğeniler. Odadan gelenler burada yer almaz:
 * orada kişiye "karşılıklı değilse öğrenmez" diye söz veriyoruz.
 */
const RECEIVED = `from swipes s join users u on u.id = s.from_id
  where s.to_id = $1 and s.kind <> 'pass' and s.source = 'swipe' and u.onboarded and ${SHOWS_FACE('u.id')}
    -- is_blocked ile aynı koşul; çok beğenilen kişide her satır için ayrı ayrı çalışmasın.
    and u.closed_at is null and s.from_id not in (select blocked_id from blocks where blocker_id = $1 union all select blocker_id from blocks where blocked_id = $1)
    and not ${ANSWERED('$1::uuid', 's.from_id', 's.created_at')}`;

async function revealsOf(db: Db, userId: string): Promise<Reveals> {
  const { from, now } = (await one<{ from: Date; now: Date }>(db, 'select reveal_from as from, now() as now from users where id = $1', [userId]))!;
  const left = Math.min(REVEAL.max, Math.floor((now.getTime() - from.getTime()) / STEP));
  return { left, nextAt: left >= REVEAL.max ? null : new Date(from.getTime() + (left + 1) * STEP).toISOString() };
}

/** Fotoğraf başına altı bölge. Dolunca en uzun süredir bakılmayan düşer. */
const KNOWN = 30_000;
const known = new Map<string, Patches>();
/** Kilitli kartın resmi. Sunucuda hazırlanır, telefona fotoğrafın kendisi ya da adresi gitmez. */
async function previewOf(file: string, secret: string): Promise<string | null> {
  try {
    const patches = known.get(file) ?? (await patchesOf(await readFile(join(config.uploadDir, file))));
    known.delete(file);
    known.set(file, patches);
    if (known.size > KNOWN) known.delete(known.keys().next().value!);
    return await veil(patches, secret);
  } catch {
    return null;
  }
}

async function toItems(list: LikeRow[], viewerId: string): Promise<LikeItem[]> {
  const people = await loadCandidates(viewerId, list.filter((row) => row.open).map((row) => row.from_id));
  const items = await Promise.all(list.map(async (row): Promise<LikeItem | null> => {
    const base = { id: row.ref, kind: row.kind, at: row.created_at.toISOString() };
    if (!row.open) return { ...base, open: false, preview: row.file && (await previewOf(row.file, row.veil)) };
    const person = people.get(row.from_id);
    return person ? { ...base, open: true, person } : null;
  }));
  return items.filter((item) => item !== null);
}

const COLUMNS = `s.ref, s.veil, s.from_id, s.kind, s.created_at, sees_liker($1, s.from_id) as open,
  (select file from photos p where p.user_id = s.from_id and p.shown order by position limit 1) as file`;

export function likeRoutes(app: FastifyInstance) {
  app.get('/likes', async (request): Promise<Likes> => {
    const list = await rows<LikeRow>(
      pool, `select ${COLUMNS} ${RECEIVED} order by open desc, (s.kind = 'super') desc, s.created_at desc limit 200`, [request.userId]);
    const plus = await one(pool, 'select 1 from users where id = $1 and plus_until > now()', [request.userId]);
    return { plus: !!plus, reveals: await revealsOf(pool, request.userId), items: await toItems(list, request.userId) };
  });

  app.post<{ Params: { id: string } }>('/likes/:id/reveal', async (request) => {
    const row = await transaction(async (db) => {
      // İki hızlı dokunuş tek hakkı iki kez harcayamasın.
      await db.query('select 1 from users where id = $1 for update', [request.userId]);
      const found = await one<LikeRow>(db, `select ${COLUMNS} ${RECEIVED} and s.ref = $2`, [request.userId, request.params.id]);
      if (!found) throw new HttpError(404, 'Bu beğeni geri alınmış.');
      if (found.open) return found;
      if ((await revealsOf(db, request.userId)).left < 1) throw new HttpError(403, `Hakkın bitti. Her ${REVEAL.everyHours} saatte bir yeni hak gelir.`);
      await db.query(
        `update users set reveal_from = greatest(reveal_from, now() - make_interval(hours => $2)) + make_interval(hours => $3) where id = $1`,
        [request.userId, REVEAL.max * REVEAL.everyHours, REVEAL.everyHours]);
      await db.query('insert into reveals (viewer_id, liker_id) values ($1, $2) on conflict do nothing', [request.userId, found.from_id]);
      return { ...found, open: true };
    });
    const [item] = await toItems([row], request.userId);
    if (!item) throw new HttpError(404, 'Bu beğeni geri alınmış.');
    return { item, reveals: await revealsOf(pool, request.userId) };
  });
}
