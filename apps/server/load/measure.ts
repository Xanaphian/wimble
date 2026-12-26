// Kalabalık denemesi: fill.ts ile doldurulmuş yerel veritabanında ana isteklerin süresini ölçer.
// Kullanım: DATABASE_URL=postgres://.../wimble_load UPLOAD_DIR=/tmp/wimble-load node load/measure.ts [json dosyası]
import { writeFile } from 'node:fs/promises';
import { buildApp } from '../src/app.ts';
import { one, pool, rows } from '../src/db.ts';
import { startNotices, tellLikes } from '../src/notices.ts';
import { assertLoadDb } from './guard.ts';

assertLoadDb();
/** İstek başına ölçülen kişi sayısı. */
const PEOPLE = 40;

type Result = { name: string; n: number; p50: number; p95: number; max: number };
const results: Result[] = [];
function report(name: string, times: number[]) {
  const sorted = times.sort((a, b) => a - b);
  const at = (share: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]! * 10) / 10;
  const result = { name, n: times.length, p50: at(0.5), p95: at(0.95), max: at(1) };
  results.push(result);
  console.log(`${name.padEnd(42)} ortanca ${String(result.p50).padStart(8)} ms   %95 ${String(result.p95).padStart(8)} ms   en uzun ${String(result.max).padStart(8)} ms`);
}
async function timed(work: () => Promise<unknown>): Promise<number> {
  const from = performance.now();
  await work();
  return performance.now() - from;
}

const app = await buildApp({ sendCode: async () => {}, revealCode: true, rateLimit: 1e9, authRateLimit: 1e9, background: 'off' });
await pool.query(`update users set likes_told_at = now() - interval '4 hours'`);
let sent = 0;
const stop = startNotices({ send: async (list) => (sent += list.length, list.map((_, i) => ({ status: 'ok' as const, id: `${sent}-${i}` }))), receipts: async () => ({}) }, (error) => console.error(error));
report('toplu beğeni bildirimi (1000 kişi)', [await timed(() => tellLikes(new Date('2026-01-01T12:00:00Z')))]);
stop();
await pool.query('truncate push_tickets');

// İstekler ---------------------------------------------------------------------
type Who = { id: string; token: string };
const who = (sql: string) => rows<Who>(pool, `select u.id, 'oturum' || u.id as token from users u ${sql} limit ${PEOPLE}`);
async function call(user: Who, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) {
  const res = await app.inject({ method, url, payload, headers: { authorization: `Bearer ${user.token}` } });
  if (res.statusCode !== 200) throw new Error(`${method} ${url}: ${res.statusCode} ${res.body}`);
  return res.json();
}
async function measure(name: string, people: Who[], method: 'GET' | 'POST' | 'DELETE', url: (user: Who) => string | null | Promise<string | null>, body?: (user: Who) => object | Promise<object>) {
  const times: number[] = [];
  for (const user of people) {
    const [target, payload] = [await url(user), await body?.(user)];
    if (target) times.push(await timed(() => call(user, method, target, payload)));
  }
  if (times.length) report(name, times);
}

const ordinary = await who(`where u.onboarded and u.closed_at is null and u.last_active_at > now() - interval '7 days' order by md5(u.id::text)`);
const busiest = (table: string, column: string) => who(`join (select ${column} as id, count(*) as n from ${table} group by 1) x on x.id = u.id where u.onboarded and u.closed_at is null order by x.n desc`);
const liked = await busiest(`(select to_id from swipes s where kind <> 'pass' and source = 'swipe' and not exists (select 1 from swipes b where b.from_id = s.to_id and b.to_id = s.from_id)) q`, 'to_id');
const swipers = await busiest('swipes', 'from_id');
const matched = await busiest('(select a as id from matches where ended_at is null union all select b from matches where ended_at is null) q', 'id');
const seated = await who(`join room_members rm on rm.user_id = u.id and rm.status = 'in' join rooms r on r.id = rm.room_id where r.closed_at is null and r.closes_at > now() + interval '20 minutes' and u.closed_at is null order by md5(u.id::text)`);
const plus = await who('where u.onboarded and u.closed_at is null and u.plus_until > now() order by (select count(*) from swipes s where s.to_id = u.id and s.kind <> \'pass\') desc');
const seat = async (u: Who) => (await one<{ room_id: string }>(pool, `select room_id from room_members where user_id = $1 and status = 'in'`, [u.id]))!.room_id;
const chat = async (u: Who) => (await one<{ id: string }>(
  pool, `select id from matches where (a = $1 or b = $1) and ended_at is null and not is_blocked(a, b) order by id limit 1`, [u.id]))?.id;
const chatUrl = (path: string) => async (u: Who) => { const id = await chat(u); return id ? `/matches/${id}/${path}` : null; };

for (const [group, people] of [['', ordinary], [', çok kaydıran', swipers], [', çok beğenilen', liked]] as const) {
  await measure(`Keşfet${group}`, people, 'GET', () => '/discover');
  await measure(`Keşfet, aralık önerisi${group}`, people, 'GET', () => '/discover/widen');
}
await measure('Beğenenler', ordinary, 'GET', () => '/likes');
await measure('Beğenenler, çok beğenilen', liked, 'GET', () => '/likes');
await measure('Beğenenler, çok beğenilen, yeniden', liked, 'GET', () => '/likes');
await measure('Beğenenler, paketli', plus, 'GET', () => '/likes');
await measure('Mesajlar', ordinary, 'GET', () => '/matches');
await measure('Mesajlar, çok eşleşen', matched, 'GET', () => '/matches');
await measure('Biten sohbetler', matched, 'GET', () => '/matches/ended');
await measure('Sohbet', matched, 'GET', chatUrl('messages'));
await measure('Mesaj gönderme', matched, 'POST', chatUrl('messages'), () => ({ body: 'Deneme' }));
await measure('Okundu', matched, 'POST', chatUrl('read'));
await measure('Odalar', ordinary, 'GET', () => '/rooms');
await measure('Oda', seated, 'GET', async (u) => `/rooms/${await seat(u)}`);
await measure('Oda mesajı', seated, 'POST', async (u) => `/rooms/${await seat(u)}/messages`, () => ({ body: 'Deneme' }));
await measure('Profilim, çok beğenilen', liked, 'GET', () => '/me');
await measure('Kaydırma', ordinary, 'POST', () => '/swipes', async (u) => ({
  kind: 'pass', userId: (await one<{ id: string }>(pool, `select id from users u where onboarded and closed_at is null and id > overlay(overlay(md5($1 || 'x') placing '4' from 13) placing '8' from 17)::uuid and not is_blocked($1::uuid, id) order by id limit 1`, [u.id]))!.id,
}));
await measure('Hesap silme', (await who(`where u.onboarded and u.closed_at is null and u.last_active_at < now() - interval '20 days' order by md5(u.id::text)`)).slice(0, 10), 'DELETE', () => '/me');
const admin = [];
for (let i = 0; i < 3; i++) admin.push(await timed(() => app.inject({ url: '/yonetim/isler', headers: { 'x-yonetim': 'yonetim' } })));
report('Yönetim sayfası', admin);

// Aynı anda --------------------------------------------------------------------
async function together(name: string, url: string, at: number, total: number) {
  const times: number[] = [];
  let next = 0;
  const all = await timed(() => Promise.all(Array.from({ length: at }, async () => {
    while (next < total) {
      const user = ordinary[next++ % ordinary.length]!;
      times.push(await timed(() => call(user, 'GET', url)));
    }
  })));
  report(`${name}, aynı anda ${at} kişi`, times);
  console.log(`${''.padEnd(42)} saniyede ${(total / all * 1000).toFixed(0)} istek`);
}
await together('Keşfet', '/discover', 20, 80);
await together('Mesajlar', '/matches', 20, 200);
await together('Odalar', '/rooms', 20, 80);

if (process.argv[2]?.endsWith('.json')) await writeFile(process.argv[2], JSON.stringify(results, null, 1));
await app.close();
await pool.end();
