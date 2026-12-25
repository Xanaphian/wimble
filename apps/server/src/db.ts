import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { config } from './config.ts';

// DATE sütunları saat dilimi kaymasın diye metin olarak gelsin.
pg.types.setTypeParser(1082, (value) => value);
// bigserial kimlikler güvenli tamsayı aralığında.
pg.types.setTypeParser(20, Number);

export const pool = new pg.Pool({ connectionString: config.databaseUrl });

export type Db = Pick<pg.Pool | pg.PoolClient, 'query'>;

export async function rows<T>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query(sql, params)).rows as T[];
}
export async function one<T>(db: Db, sql: string, params: unknown[] = []): Promise<T | null> {
  return (await rows<T>(db, sql, params))[0] ?? null;
}

export async function transaction<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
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
