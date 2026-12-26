// Profildeki sesli tanıtım: kaydı temizler, saklar ve çalara parça parça verir.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { FastifyInstance } from 'fastify';
import { LIMITS, type VoiceIntro } from '@wimble/shared';
import { config } from './config.ts';
import { one, pool, transaction } from './db.ts';
import { HttpError } from './errors.ts';
import { loadMe } from './profiles.ts';

const run = promisify(execFile);
const DIR = join(config.uploadDir, 'tanitim');
const drop = (file: string) => unlink(join(DIR, file)).catch(() => {});

export type IntroRow = { intro_file: string | null; intro_seconds: number | null };
export const toIntro = (row: IntroRow): VoiceIntro | null =>
  row.intro_file && row.intro_seconds ? { url: `/tanitim/${row.intro_file}`, seconds: row.intro_seconds } : null;

/** Telefonlar m4a, tarayıcılar webm, ogg ya da mp4 kaydeder. Tür dosyanın adına değil başına bakılarak bulunur. */
function formatOf(data: Buffer): 'mov' | 'matroska' | 'ogg' | null {
  if (data.toString('latin1', 4, 8) === 'ftyp') return 'mov';
  if (data.readUInt32BE(0) === 0x1a45dfa3) return 'matroska';
  if (data.toString('latin1', 0, 4) === 'OggS') return 'ogg';
  return null;
}

/** Bundan sessiz kayıtta konuşma yoktur: mikrofon kapalı ya da eli üstünde kalmış. */
const SILENT_DB = -45;

/**
 * Her kaydı bütün telefonların çalabildiği tek biçime (m4a) çevirir, ses düzeyini eşitler, gömülü bilgileri siler.
 * ffmpeg'e tür elle verilir ve yalnızca yerel dosya açtırılır; çalma listesi gibi bir dosyayla başka adresler okutulamaz.
 */
async function clean(data: Buffer): Promise<{ file: string; seconds: number }> {
  const broken = new HttpError(400, 'Bu kayıt açılamadı. Yeniden kaydetmeyi dene.');
  const format = data.length > 16 && formatOf(data);
  if (!format) throw broken;
  const file = `${randomUUID()}.m4a`;
  const out = join(DIR, file);
  const work = await mkdtemp(join(tmpdir(), 'wimble-ses-'));
  try {
    await mkdir(DIR, { recursive: true });
    await writeFile(join(work, 'kayit'), data);
    const { stdout, stderr } = await run('ffmpeg', [
      '-hide_banner', '-nostdin', '-nostats', '-progress', 'pipe:1',
      '-protocol_whitelist', 'file', '-f', format, '-t', String(LIMITS.introMaxSeconds), '-i', join(work, 'kayit'),
      '-map', '0:a:0', '-map_metadata', '-1', '-map_chapters', '-1',
      '-af', 'volumedetect,highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11',
      '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '64k', '-threads', '1', '-movflags', '+faststart', '-f', 'mp4', out,
    ], { timeout: 20_000, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024 }).catch((error) => {
      if (error.code === 'ENOENT') throw new Error('Sunucuda ffmpeg kurulu değil, sesli tanıtım kaydedilemiyor.');
      throw broken;
    });
    const seconds = Number([...stdout.matchAll(/^out_time_us=(\d+)$/gm)].at(-1)?.[1] ?? 0) / 1_000_000;
    const loudest = Number(stderr.match(/max_volume: (-?[\d.]+) dB/)?.[1] ?? -Infinity);
    // Kayıt düğmesi ile mikrofonun açılması arasında biraz kaybolur.
    if (seconds < LIMITS.introMinSeconds - 0.5) throw new HttpError(400, `Biraz kısa oldu. En az ${LIMITS.introMinSeconds} saniye konuş.`);
    if (loudest < SILENT_DB) throw new HttpError(400, 'Kayıtta sesini duyamadık. Mikrofonunu kontrol edip yeniden dene.');
    return { file, seconds: Math.min(LIMITS.introMaxSeconds, Math.max(1, Math.round(seconds))) };
  } catch (error) {
    await drop(file);
    throw error;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Kaydı değiştirir ya da siler; eskisinin dosyası durmaz. */
async function setIntro(userId: string, next: { file: string; seconds: number } | null) {
  const old = await transaction(async (db) => {
    const row = await one<IntroRow>(db, 'select intro_file, intro_seconds from users where id = $1 for update', [userId]);
    await db.query('update users set intro_file = $2, intro_seconds = $3 where id = $1', [userId, next?.file ?? null, next?.seconds ?? null]);
    return row?.intro_file;
  });
  if (old) await drop(old);
}
export const dropIntro = (userId: string) => setIntro(userId, null);

export function introRoutes(app: FastifyInstance) {
  app.post('/me/intro', { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (request) => {
    const upload = await request.file();
    if (!upload) throw new HttpError(400, 'Kayıt gelmedi. Yeniden dene.');
    const next = await clean(await upload.toBuffer());
    await setIntro(request.userId, next).catch(async (error) => {
      await drop(next.file);
      throw error;
    });
    return loadMe(request.userId);
  });
  app.delete('/me/intro', async (request) => {
    await dropIntro(request.userId);
    return loadMe(request.userId);
  });
}

/** Fotoğraflar gibi adresi bilen açar; adres tahmin edilemez. iPhone sesi ancak aralık (Range) istekleriyle çalar. */
export function introFiles(app: FastifyInstance) {
  app.get<{ Params: { file: string } }>('/tanitim/:file', async (request, reply) => {
    const { file } = request.params;
    const path = join(DIR, file);
    const size = /^[\w-]+\.m4a$/.test(file) ? (await stat(path).catch(() => null))?.size : undefined;
    if (!size) throw new HttpError(404, 'Bu ses kaydı kaldırılmış.');
    // Silinen kayıt ara sunucularda kalmasın diye "public" değil.
    reply.type('audio/mp4').header('accept-ranges', 'bytes').header('cache-control', 'private, max-age=86400');
    const [, from, to] = request.headers.range?.match(/^bytes=(\d*)-(\d*)$/) ?? [];
    if (!from && !to) return reply.header('content-length', size).send(createReadStream(path));
    const start = from ? Number(from) : Math.max(0, size - Number(to));
    const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
    if (start > end) return reply.code(416).header('content-range', `bytes */${size}`).send();
    return reply.code(206).header('content-range', `bytes ${start}-${end}/${size}`).header('content-length', end - start + 1)
      .send(createReadStream(path, { start, end }));
  });
}
