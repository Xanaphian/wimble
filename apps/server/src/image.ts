import sharp from 'sharp';
import { HttpError } from './errors.ts';

// Yalnızca telefonların ve tarayıcıların verdiği fotoğraf türleri açılır. SVG gibi, içindeki yazıya göre
// çizilen dosyalar sunucuyu uzun süre meşgul edebilir.
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({ operation: ['VipsForeignLoadJpeg', 'VipsForeignLoadPng', 'VipsForeignLoadWebp', 'VipsForeignLoadHeif', 'VipsForeignLoadNsgif'] });

/** Küçücük bir dosya açılınca belleği doldurmasın. Telefonların en büyük fotoğrafları bunun altındadır. */
const MAX_PIXELS = 120_000_000;

/** Yüklenen resmi yeniden kodlar; konum gibi gömülü bilgiler (EXIF) kalmaz. `fit: cover` profil fotoğrafının kırpmasıdır. */
export async function toJpeg(data: Buffer, fit: 'cover' | 'inside'): Promise<Buffer> {
  try {
    return await sharp(data, { limitInputPixels: MAX_PIXELS }).rotate()
      .resize({ width: 1080, height: 1440, ...(fit === 'cover' ? { fit, position: 'attention' } : { fit, withoutEnlargement: true }) })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    throw new HttpError(400, 'Bu dosya açılamadı. Başka bir fotoğraf dene.');
  }
}
