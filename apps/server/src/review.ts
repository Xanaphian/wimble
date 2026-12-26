import { randomUUID } from 'node:crypto';
import { rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { PHOTO_RULES, REJECTED_PHOTO_DAYS, type PhotoRuleId } from '@wimble/shared';
import { z } from 'zod';
import { config } from './config.ts';
import { one, pool, rows } from './db.ts';
import { hub } from './hub.ts';

export const photoDecisions = z.object({
  photos: z.array(z.object({ id: z.uuid(), rule: z.enum(PHOTO_RULES.map((r) => r.id) as [PhotoRuleId, ...PhotoRuleId[]]).nullable() })).min(1).max(50),
});

/** İnceleme sırası, kişi kişi. Kaydını bitirmemişler de girer ki Wimble'a girdiklerinde beklemesinler. */
export const waitingPhotos = () => rows(
  pool,
  `select u.id, u.name, extract(year from age(u.birthdate))::int as age, min(p.created_at) as at,
     json_agg(json_build_object('id', p.id, 'url', '/photos/' || p.file, 'shown', p.shown) order by p.position) as photos
   from photos p join users u on u.id = p.user_id
   where p.reviewed_at is null and u.closed_at is null group by u.id order by at limit 50`);

/** `rule` boşsa fotoğraf uygundur. Bu arada sahibinin sildiği fotoğraf atlanır. */
export async function reviewPhotos(decisions: z.infer<typeof photoDecisions>['photos']): Promise<void> {
  const owners = new Set<string>();
  const appeared = new Set<string>();
  for (const { id, rule } of decisions) {
    const photo = await one<{ user_id: string; file: string; visible: boolean }>(
      pool, 'select user_id, file, has_photo(user_id) as visible from photos where id = $1', [id]);
    if (!photo) continue;
    // Kaldırılan fotoğrafın adresi değişir; daha önce kopyalanmış bağlantı açılmaz.
    const file = rule ? photo.file.replace(/^[^.]+/, randomUUID()) : photo.file;
    if (rule) await rename(join(config.uploadDir, photo.file), join(config.uploadDir, file)).catch(() => {});
    const saved = await one(
      pool, 'update photos set shown = $2::text is null, rejected_for = $2, reviewed_at = now(), file = $3 where id = $1 returning id', [id, rule, file]);
    if (!saved) {
      if (rule) await unlink(join(config.uploadDir, file)).catch(() => {});
      continue;
    }
    owners.add(photo.user_id);
    if (!rule && !photo.visible) appeared.add(photo.user_id);
  }
  hub.send(owners, { type: 'me' });
  await pool.query('update users set seen_from = now() where id = any($1)', [[...appeared]]);
  // Fotoğrafı beklerken gönderdiği beğeniler karşı tarafta şimdi görünür.
  const liked = await rows<{ to_id: string }>(
    pool, `select distinct to_id from swipes where from_id = any($1) and kind <> 'pass' and source = 'swipe'`, [[...appeared]]);
  hub.send(liked.map((l) => l.to_id), { type: 'liked' });
}

/** Kaldırılan fotoğraflar, sahibi nedenini görebilsin diye kısa süre durur, sonra silinir. */
export async function forgetRejectedPhotos(): Promise<void> {
  const old = await rows<{ file: string }>(
    pool, 'delete from photos where rejected_for is not null and reviewed_at < now() - make_interval(days => $1) returning file', [REJECTED_PHOTO_DAYS]);
  await Promise.all(old.map((p) => unlink(join(config.uploadDir, p.file)).catch(() => {})));
}
