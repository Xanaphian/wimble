import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { REVEAL, type LikeItem, type Likes, type Reveals } from '@wimble/shared';
import sharp from 'sharp';
import { config } from './config.ts';
import { one, pool, rows, SHOWS_FACE, transaction, type Db } from './db.ts';
import { HttpError } from './errors.ts';
import { loadCandidates } from './profiles.ts';

type LikeRow = { ref: string; from_id: string; kind: 'like' | 'super'; created_at: Date; file: string | null; open: boolean };

const STEP = REVEAL.everyHours * 3_600_000;

/**
 * Bana gelen, henüz yanıtlamadığım beğeniler. Odadan gelenler burada yer almaz:
 * orada kişiye "karşılıklı değilse öğrenmez" diye söz veriyoruz.
 */
const RECEIVED = `from swipes s join users u on u.id = s.from_id
  where s.to_id = $1 and s.kind <> 'pass' and s.source = 'swipe' and u.onboarded and ${SHOWS_FACE('u.id')}
    -- is_blocked ile aynı koşul; çok beğenilen kişide her satır için ayrı ayrı çalışmasın.
    and u.closed_at is null and s.from_id not in (select blocked_id from blocks where blocker_id = $1 union all select blocker_id from blocks where blocked_id = $1)
    and not exists (select 1 from swipes mine where mine.from_id = $1 and mine.to_id = s.from_id)`;

async function revealsOf(db: Db, userId: string): Promise<Reveals> {
  const { from, now } = (await one<{ from: Date; now: Date }>(db, 'select reveal_from as from, now() as now from users where id = $1', [userId]))!;
  const left = Math.min(REVEAL.max, Math.floor((now.getTime() - from.getTime()) / STEP));
  return { left, nextAt: left >= REVEAL.max ? null : new Date(from.getTime() + (left + 1) * STEP).toISOString() };
}

/** Bir resim yarım kilobayt kadardır. Dolunca en uzun süredir bakılmayan düşer. */
const PREVIEWS = 30_000;
const previews = new Map<string, string>();
function remember(file: string, url: string): string {
  previews.delete(file);
  previews.set(file, url);
  if (previews.size > PREVIEWS) previews.delete(previews.keys().next().value!);
  return url;
}
/** Kilitli kartın resmi. Bulanıklaştırma sunucuda yapılır; telefona giden 16 piksellik lekeden yüz geri çıkarılamaz. */
async function previewOf(file: string): Promise<string | null> {
  const known = previews.get(file);
  if (known) return remember(file, known);
  try {
    const image = await sharp(await readFile(join(config.uploadDir, file))).resize(12, 16, { fit: 'cover' }).blur(1.2).jpeg({ quality: 60 }).toBuffer();
    return remember(file, `data:image/jpeg;base64,${image.toString('base64')}`);
  } catch {
    return null;
  }
}

async function toItems(list: LikeRow[], viewerId: string): Promise<LikeItem[]> {
  const people = await loadCandidates(viewerId, list.filter((row) => row.open).map((row) => row.from_id));
  const items = await Promise.all(list.map(async (row): Promise<LikeItem | null> => {
    const base = { id: row.ref, kind: row.kind, at: row.created_at.toISOString() };
    if (!row.open) return { ...base, open: false, preview: row.file && (await previewOf(row.file)) };
    const person = people.get(row.from_id);
    return person ? { ...base, open: true, person } : null;
  }));
  return items.filter((item) => item !== null);
}

const COLUMNS = `s.ref, s.from_id, s.kind, s.created_at, sees_liker($1, s.from_id) as open,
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
