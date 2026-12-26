// Kalabalık denemesi: arka plan işlerinin süresini ölçer. Kullanım measure.ts ile aynıdır.
import { pool } from '../src/db.ts';
import { makeDailyPairs, refreshModel, refreshStats } from '../src/ranking.ts';
import { assertLoadDb } from './guard.ts';

assertLoadDb();
async function report(name: string, work: () => Promise<unknown>) {
  const from = performance.now();
  await work();
  console.log(`${name.padEnd(24)} ${((performance.now() - from) / 1000).toFixed(1).padStart(8)} sn`);
}
await report('özetler, herkes', () => refreshStats());
await report('özetler, son 5 dakika', () => refreshStats(new Date(Date.now() - 300_000)));
await report('ortak model', () => refreshModel());
await pool.query('delete from daily_pairs where day = wimble_day()');
await report('günün eşleşmesi', () => makeDailyPairs());
await pool.end();
