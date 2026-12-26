// Kalabalık denemesi: yerel bir veritabanını on binlerce uydurma kişiyle doldurur.
// Kullanım: DATABASE_URL=postgres://.../wimble_load UPLOAD_DIR=/tmp/wimble-load node load/fill.ts [kişi sayısı]
import { link, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULTS, SIZE } from '@wimble/rank';
import { DISTRICTS, INTERESTS, ROOM_TOPICS } from '@wimble/shared';
import { config } from '../src/config.ts';
import { migrate, pool } from '../src/db.ts';
import { refreshStats } from '../src/ranking.ts';
import { assertLoadDb } from './guard.ts';

assertLoadDb();
const PEOPLE = Number(process.argv[2] ?? 50_000);
/** Kişi başına ortalama kaydırma. */
const SWIPES = 50;

await pool.query('drop schema public cascade; create schema public');
await migrate();

const db = await pool.connect();
const started = Date.now();
async function step(name: string, sql: string, params: unknown[] = []) {
  const { rowCount } = await db.query(sql, params);
  if (name) console.log(`${((Date.now() - started) / 1000).toFixed(0).padStart(4)} sn  ${name}: ${rowCount?.toLocaleString('tr')}`);
}
// Aynı sayıyla her seferinde aynı kalabalık çıksın.
await step('', 'select setseed(0.42)');
await step('', `set work_mem = '256MB'`);
// Yabancı anahtarlar satır satır denetlenmesin, doldurma hızlansın.
await step('', 'set session_replication_role = replica');
await step('', 'create temp table places (n serial, id text, lat float8, lng float8)');
// Önce İstanbul: kalabalığın yarısından çoğu orada olsun.
await step('', 'insert into places (id, lat, lng) select * from unnest($1::text[], $2::float8[], $3::float8[])',
  [DISTRICTS.map((d) => d.id), DISTRICTS.map((d) => d.lat), DISTRICTS.map((d) => d.lng)]);

// Etkinlik: çoğu kişi uygulamayı bir süre önce bırakmıştır, bir kısmı bugün açmıştır.
await step('kişi', `
  insert into users (id, phone, created_at, last_active_at, onboarded, name, birthdate, gender, interested_in, intent, bio, prompts, interests, district, lat, lng,
    min_age, max_age, max_km, plus_until, verified_at, closed_at, seen_from)
  select overlay(overlay(md5('kisi' || i) placing '4' from 13) placing '8' from 17)::uuid, '+90599' || lpad(i::text, 7, '0'), t.active - random() * interval '300 days', t.active, random() < 0.97, 'Kişi ' || i,
    current_date - (t.age * 365.25 + random() * 365)::int, t.gender,
    case when random() < 0.1 then '{woman,man,nonbinary}' when t.gender = 'woman' then '{man}' when t.gender = 'man' then '{woman}' else '{woman,man,nonbinary}' end::text[],
    (array['serious', 'open', 'casual', 'friends'])[1 + floor(random() * 4)], case when random() < 0.7 then repeat('Uydurma bir tanıtım yazısı. ', 1 + (random() * 6)::int) else '' end,
    case when random() < 0.6 then '[{"id":"sunday","answer":"Uzun bir kahvaltı ve sahilde yürüyüş."},{"id":"song","answer":"Üç haftadır aynı şarkı."}]' else '[]' end::jsonb,
    (select array_agg(distinct ($2::text[])[1 + floor(random() * cardinality($2::text[]))::int]) from generate_series(1, 5) where i > 0),
    p.id, p.lat, p.lng, greatest(18, t.age - 3 - (random() * 6)::int), least(99, t.age + 3 + (random() * 10)::int),
    (array[5, 15, 30, 30, 30, 50, 100, 20100])[1 + floor(random() * 8)],
    case when random() < 0.05 then now() + interval '10 days' end, case when random() < 0.2 then now() end, case when random() < 0.01 then now() end, t.active - random() * interval '290 days'
  from (select i, case when random() < 0.4 then 'woman' when random() < 0.95 then 'man' else 'nonbinary' end as gender,
      18 + floor(power(random(), 1.8) * 42)::int as age, now() - power(random(), 4) * interval '365 days' as active,
      -- where i > 0: satır başına yeniden seçilsin.
      1 + floor(case when random() < 0.6 then random() * 45 else random() * $3 end)::int as place
    from generate_series(1, $1::int) i) t join places p on p.n = t.place`, [PEOPLE, INTERESTS, DISTRICTS.length]);

await step('fotoğraf', `
  insert into photos (user_id, file, position, shown, reviewed_at, fingerprint)
  select u.id, md5(u.id::text || n) || '.h200.jpg', n, random() < 0.96, now(), (random() * 9e18)::bigint::bit(64)
  from users u, generate_series(1, 4) n where n <= 1 + abs(hashtext(u.id::text)) % 4`);
await step('oturum', `insert into sessions (token_hash, user_id, expires_at)
  select encode(sha256(('oturum' || id)::bytea), 'hex'), id, now() + interval '60 days' from users`);
await step('telefon', `insert into devices (session, token) select token_hash, 'ExponentPushToken[' || left(token_hash, 22) || ']' from sessions where random() < 0.6`);

// Sırası olan listeler: küçük sıradakiler daha çok beğenilir, daha çok kaydırır.
await step('', `create temp table crowd as select id, gender, interested_in, last_active_at, row_number() over (partition by gender order by random()) as r from users where onboarded`);
await step('', 'create index on crowd (gender, r); analyze crowd');
await step('', 'create temp table sizes as select gender, count(*)::int as n from crowd group by gender');
await step('kaydırma', `
  insert into swipes (from_id, to_id, kind, source, created_at)
  select c.id, o.id, case when x < 0.01 then 'super' when x < case c.gender when 'man' then 0.45 else 0.15 end then 'like' else 'pass' end,
    case when random() < 0.02 then 'room' else 'swipe' end, c.last_active_at - power(random(), 2) * interval '120 days'
  from (select c.*, row_number() over (order by random()) as k from crowd c) c
  cross join lateral generate_series(1, least(6000, ceil($1 * 0.35 * power($2 / k::float8, 0.65)))::int) g
  cross join lateral (select random() as x, c.interested_in[1 + floor(random() * cardinality(c.interested_in))::int] as want, g) t
  join sizes z on z.gender = t.want
  cross join lateral (select 1 + floor(power(random(), 2) * z.n)::int as r, t.g) h
  join crowd o on o.gender = t.want and o.r = h.r
  where o.id <> c.id on conflict do nothing`, [SWIPES, PEOPLE]);
await step('karşılık', `
  insert into swipes (from_id, to_id, kind, source, created_at)
  select s.to_id, s.from_id, case when random() < 0.35 then 'like' else 'pass' end, 'swipe', least(now(), s.created_at + random() * interval '3 days')
  from swipes s where s.kind <> 'pass' and random() < 0.3 on conflict do nothing`);
await step('eşleşme', `
  insert into matches (a, b, source, created_at) select s.from_id, s.to_id, 'swipe', greatest(s.created_at, o.created_at)
  from swipes s join swipes o on o.from_id = s.to_id and o.to_id = s.from_id where s.from_id < s.to_id and s.kind <> 'pass' and o.kind <> 'pass'`);
await step('biten eşleşme', `update matches set ended_at = now() - random() * interval '30 days' where random() < 0.15`);
await step('ayrılık', 'insert into parted select a, b from matches where ended_at is not null on conflict do nothing');
await step('mesaj', `
  insert into messages (match_id, sender_id, body, created_at, read_at)
  select m.id, case when random() < 0.5 then m.a else m.b end, repeat('Uydurma mesaj. ', 1 + (random() * 5)::int), at, case when random() < 0.93 then at + interval '5 minutes' end
  from (select *, 60 * power(random(), 3) as many from matches) m
  cross join lateral generate_series(1, m.many::int) g
  cross join lateral (select least(now(), m.created_at + g * interval '20 minutes') as at) t order by at`);

await step('oda', `
  insert into rooms (owner_id, title, topic, district, lat, lng, entry, capacity, created_at, closes_at, closed_at, crowd)
  select u.id, 'Uydurma oda ' || u.k, ($1::text[])[1 + u.k % cardinality($1::text[])], u.district, u.lat, u.lng, case when random() < 0.3 then 'approval' else 'open' end,
    4 + (random() * 8)::int, t.at, case when u.k <= $2 / 100 then now() + random() * interval '3 hours' else t.at + interval '4 hours' end,
    case when u.k > $2 / 100 then t.at + interval '3 hours' end, case when random() < 0.1 then 'women' when random() < 0.1 then 'balanced' else 'all' end
  from (select *, row_number() over (order by random()) as k from users where onboarded) u
  cross join lateral (select case when u.k <= $2 / 100 then now() - random() * interval '2 hours' else now() - interval '1 day' - random() * interval '80 days' end as at) t
  where u.k <= $2 / 2`, [ROOM_TOPICS.map((t) => t.id), PEOPLE]);
await step('', 'create temp table seated as select id, row_number() over (order by id) as n from users where onboarded');
await step('', 'create index on seated (n); analyze seated');
await step('sandalye', `
  insert into room_members (room_id, user_id, status, approved, joined_at)
  select r.id, m.id, case when r.closed_at is null then 'in' else 'left' end, true, r.created_at + interval '1 minute'
  from (select *, row_number() over (order by closed_at desc nulls first) as k from rooms) r
  cross join lateral (select r.owner_id as id union all
    select s.id from generate_series(0, 5) g join seated s on s.n = 1 + (r.k * 6 + g) % (select count(*) from seated)) m
  on conflict do nothing`);
await step('masa arkadaşı', `
  insert into tablemates (a, b, room_id, met_at)
  select distinct on (x.user_id, y.user_id) x.user_id, y.user_id, x.room_id, x.joined_at from room_members x join room_members y on y.room_id = x.room_id and x.user_id < y.user_id`);
await step('oda mesajı', `
  insert into room_messages (room_id, sender_id, sender_name, body, created_at)
  select r.id, r.owner_id, 'Kişi', repeat('Uydurma oda mesajı. ', 1 + (random() * 3)::int), r.created_at + g * interval '1 minute'
  from rooms r cross join lateral generate_series(1, 5 + (random() * 40)::int) g`);

await step('engel', `
  insert into blocks (blocker_id, blocked_id, created_at) select from_id, to_id, created_at from swipes where kind = 'pass' and random() < 0.01`);
await step('şikâyet', `
  insert into reports (reporter_id, reported_id, reason, created_at, resolved_at)
  select blocker_id, blocked_id, 'spam', created_at, case when random() < 0.9 then now() end from blocks where random() < 0.1`);
await step('açılan beğeni', `insert into reveals (viewer_id, liker_id) select to_id, from_id from swipes where kind <> 'pass' and random() < 0.05`);
await step('günün eşleşmesi', `
  insert into daily_pairs (day, a, b)
  select day, least(x.id, y.id), greatest(x.id, y.id) from generate_series(0, 30) back cross join lateral (select wimble_day() - back as day) d
  join seated x on x.n % 5 = back % 5 and x.n % 2 = 0 join seated y on y.n = x.n + 1 on conflict do nothing`);
await step('eğilim', `
  insert into tastes (user_id, weights, swipes)
  select from_id, (select array_agg(w + (random() - 0.5) * 0.4 order by i) from unnest($1::float8[]) with ordinality d (w, i) where n > 0)::real[], n
  from (select from_id, count(*)::int as n from swipes group by from_id having count(*) >= 10) s`, [DEFAULTS.slice(0, SIZE)]);
await step('', 'reset session_replication_role');
await step('', 'vacuum analyze');
db.release();
await refreshStats();

// Beğenenler'deki bulanık resim gerçek dosyadan üretilir. Aynı birkaç fotoğraf bütün adlara bağlanır, yer kaplamaz.
await rm(config.uploadDir, { recursive: true, force: true });
await mkdir(config.uploadDir, { recursive: true });
const demo = new URL('../../../packages/demo/photos/', import.meta.url).pathname;
const faces = (await readdir(demo)).filter((f) => f.endsWith('.jpg'));
const files = (await pool.query<{ file: string }>('select file from photos')).rows;
for (let i = 0; i < files.length; i += 500) {
  await Promise.all(files.slice(i, i + 500).map(({ file }, n) => link(join(demo, faces[(i + n) % faces.length]!), join(config.uploadDir, file))));
}
const { size } = (await pool.query(`select pg_size_pretty(pg_database_size(current_database())) as size`)).rows[0];
console.log(`Hazır: ${files.length.toLocaleString('tr')} fotoğraf, veritabanı ${size}, ${((Date.now() - started) / 1000).toFixed(0)} sn.`);
await pool.end();
