import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { config } from './config.ts';

// DATE sütunları saat dilimi kaymasın diye metin olarak gelsin.
pg.types.setTypeParser(1082, (value) => value);
// bigserial kimlikler güvenli tamsayı aralığında.
pg.types.setTypeParser(20, Number);

// Sorgularımız kısa; JIT derlemesi kazandırdığından çok daha uzun sürüyor.
export const pool = new pg.Pool({ connectionString: config.databaseUrl, onConnect: async (client) => void (await client.query('set jit = off')) });

// Boştaki bağlantı koparsa (veritabanı yeniden başladı) süreç düşmesin; havuz yenisini açar.
pool.on('error', (error) => console.error('veritabanı bağlantısı koptu:', error.message));

export type Db = Pick<pg.Pool | pg.PoolClient, 'query'>;

export async function rows<T>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query(sql, params)).rows as T[];
}
export async function one<T>(db: Db, sql: string, params: unknown[] = []): Promise<T | null> {
  return (await rows<T>(db, sql, params))[0] ?? null;
}

/**
 * has_photo ile aynı koşul, sorgunun içine açılmış olarak. İşlev, listelenen herkes için ayrı bir sorgu çalıştırır;
 * böyle yazılınca veritabanı önce ucuz koşullarla eler, fotoğrafa yalnızca kalanlar için bakar.
 */
export const SHOWS_FACE = (person: string) => `exists (select 1 from photos face where face.user_id = ${person} and face.shown)`;

/**
 * `me` bu beğeniyi yanıtlamış mı? Kilitli beğenide geçmek, o gün bitene kadar (04.00) yanıt sayılmaz: kart hemen
 * kaybolsaydı geçilen kişinin beğendiği anlaşılırdı. Kim olduğu geçilmeden önce görülmüşse beklenmez.
 * `at` beğeninin geldiği andır.
 */
export const ANSWERED = (me: string, liker: string, at: string) => `exists (
  select 1 from swipes mine where mine.from_id = ${me} and mine.to_id = ${liker} and not (
    mine.kind = 'pass' and mine.created_at > ${at}
    and mine.created_at >= (wimble_day() + interval '4 hours') at time zone 'Europe/Istanbul'
    and not exists (select 1 from users plus where plus.id = ${me} and plus.plus_until > now())
    and not exists (select 1 from reveals seen where seen.viewer_id = ${me} and seen.liker_id = ${liker} and seen.created_at < mine.created_at)
    and not exists (select 1 from parted x where x.a = least(${me}, ${liker}) and x.b = greatest(${me}, ${liker}))))`;

export async function transaction<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  // Kullanımdaki bağlantının kopması da süreci düşürmesin; sıradaki sorgu zaten hata verir.
  const lost = (error: Error) => void (broken = error);
  client.on('error', lost);
  try {
    await client.query('begin');
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    // Bağlantı koptuysa geri alma da başarısız olur; asıl hata kaybolmasın, bağlantı havuza dönmesin.
    await client.query('rollback').catch(lost);
    throw error;
  } finally {
    client.off('error', lost);
    client.release(broken);
  }
}

export async function migrate(): Promise<void> {
  const dir = new URL('../migrations/', import.meta.url);
  await transaction(async (db) => {
    await db.query('select pg_advisory_xact_lock(727401)');
    await db.query('create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())');
    const done = new Set((await rows<{ name: string }>(db, 'select name from migrations')).map((r) => r.name));
    for (const name of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await db.query(await readFile(new URL(name, dir), 'utf8'));
      await db.query('insert into migrations (name) values ($1)', [name]);
    }
  });
}
