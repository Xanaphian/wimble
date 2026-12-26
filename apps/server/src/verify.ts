import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { POSES, type PoseId } from '@wimble/shared';
import sharp from 'sharp';
import { z } from 'zod';
import { config } from './config.ts';
import { one, pool, transaction } from './db.ts';
import { HttpError } from './errors.ts';
import { hub } from './hub.ts';
import { notices } from './notices.ts';
import { loadMe } from './profiles.ts';
import { fingerprint } from './tone.ts';

/** Buradaki dosyalar kimseye adresle açılmaz, yalnızca yönetim sayfası okur. */
const PRIVATE = join(config.uploadDir, 'ozel');
export const privateFile = (file: string) => join(PRIVATE, file);
const drop = (file: string) => unlink(privateFile(file)).catch(() => {});

/** Yüklenen resmi, içindeki konum gibi bilgileri silerek özel klasöre yazar. */
async function savePrivate(request: FastifyRequest) {
  const upload = await request.file();
  if (!upload) throw new HttpError(400, 'Fotoğraf seçilmedi.');
  const data = await upload.toBuffer();
  const field = (name: string) => {
    const f = upload.fields[name];
    return f && !Array.isArray(f) && f.type === 'field' ? String(f.value) : '';
  };
  const file = `${randomUUID()}.jpg`;
  let image: Buffer;
  try {
    image = await sharp(data).rotate().resize({ width: 1080, height: 1440, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    throw new HttpError(400, 'Bu dosya açılamadı. Başka bir fotoğraf dene.');
  }
  return {
    file, data, field,
    write: async () => {
      await mkdir(PRIVATE, { recursive: true });
      await writeFile(privateFile(file), image);
    },
  };
}

/** Selfie karar verilince ya da hesap silinince durmaz. */
export async function dropSelfie(userId: string) {
  const old = await one<{ file: string }>(pool, 'delete from selfies where user_id = $1 returning file', [userId]);
  if (old) await drop(old.file);
}

/** Selfie'yi bir insan profil fotoğraflarıyla karşılaştırır; yüz verisi çıkarılmaz. */
export function selfieRoutes(app: FastifyInstance) {
  app.post('/me/selfie', async (request) => {
    const { file, field, write } = await savePrivate(request);
    const pose = z.enum(POSES.map((p) => p.id) as [PoseId, ...PoseId[]]).parse(field('pose'));
    await write();
    // İki yükleme üst üste binerse sonuncusu kalır, ötekinin dosyası silinir.
    const old = await transaction(async (db) => {
      await db.query('select 1 from users where id = $1 for update', [request.userId]);
      const before = await one<{ file: string }>(db, 'delete from selfies where user_id = $1 returning file', [request.userId]);
      await db.query('insert into selfies (user_id, file, pose) values ($1, $2, $3)', [request.userId, file, pose]);
      return before;
    });
    if (old) await drop(old.file);
    return loadMe(request.userId);
  });
}

/** `file`: inceleyenin baktığı selfie. O sırada yenisi yüklendiyse karar ona geçmez. */
export async function decideSelfie(userId: string, accept: boolean, file?: string) {
  const selfie = await one<{ file: string }>(
    pool, 'select file from selfies where user_id = $1 and rejected_at is null and ($2::text is null or file = $2)', [userId, file ?? null]);
  if (!selfie) throw new HttpError(404, 'Bu selfie artık yok.');
  if (accept) {
    await pool.query('update users set verified_at = now() where id = $1', [userId]);
    await dropSelfie(userId);
  } else {
    await pool.query('update selfies set rejected_at = now() where user_id = $1', [userId]);
    await drop(selfie.file);
  }
  hub.send(userId, { type: 'me' });
  notices.selfie(userId, accept);
}

/** "Bu benim fotoğrafım": üye olmayan biri de fotoğrafının kullanıldığını bildirebilir. */
export function claimRoutes(app: FastifyInstance) {
  app.post('/photo-claims', { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (request) => {
    const { file, data, field, write } = await savePrivate(request);
    const contact = z.email('E-posta adresini kontrol et.').max(200).parse(field('contact').trim());
    const detail = field('detail').trim().slice(0, 1000);
    // Profil fotoğraflarıyla aynı kırpmadan geçer ki aynı görselin izi tutsun.
    const print = await fingerprint(await sharp(data).rotate().resize({ width: 1080, height: 1440, fit: 'cover', position: 'attention' }).flatten({ background: '#ffffff' }).toBuffer());
    await write();
    await pool.query('insert into photo_claims (contact, detail, file, fingerprint) values ($1, $2, $3, $4::bit(64))', [contact, detail, file, print]);
    return { ok: true };
  });
}

export async function resolveClaim(id: string) {
  const claim = await one<{ file: string }>(pool, 'update photo_claims set resolved_at = now() where id = $1 and resolved_at is null returning file', [id]);
  if (!claim) throw new HttpError(404, 'Bu başvuru kapanmış.');
  await drop(claim.file);
}
