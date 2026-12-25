// Yerel deneme verisi: çizilmiş portreli kişiler ve açık odalar. Yalnızca geliştirmede çalışır.
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { PEOPLE, portrait, ROOMS } from '@wimble/demo';
import { DISTRICTS, ROOM_RULES } from '@wimble/shared';
import sharp from 'sharp';
import { config, isProduction } from './config.ts';
import { migrate, one, pool } from './db.ts';

if (isProduction) throw new Error('Deneme verisi yayındaki veritabanına yazılamaz.');

await migrate();
await mkdir(config.uploadDir, { recursive: true });
// Deneme numaraları +90500000xxxx aralığındadır; yalnızca onlar yenilenir.
await pool.query(`delete from users where phone like '+90500000%'`);

const ids: string[] = [];
for (const [i, p] of PEOPLE.entries()) {
  const place = DISTRICTS.find((d) => d.id === p.district)!;
  const birthYear = new Date().getFullYear() - p.age - 1;
  const user = await one<{ id: string }>(
    pool,
    `insert into users (phone, onboarded, name, birthdate, gender, intent, bio, prompts, interests, district, lat, lng)
     values ($1, true, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
    [`+90500000${String(i).padStart(4, '0')}`, p.name, `${birthYear}-12-31`, p.gender, p.intent, p.bio, JSON.stringify(p.prompts), p.interests, p.district, place.lat, place.lng]);
  ids.push(user!.id);
  for (const [n, look] of p.looks.entries()) {
    const file = `${randomUUID()}.jpg`;
    await sharp(Buffer.from(portrait(look, n === 0 ? 1 : 1.12))).resize(1080, 1440).jpeg({ quality: 86 }).toFile(join(config.uploadDir, file));
    await pool.query('insert into photos (user_id, file, position) values ($1, $2, $3)', [user!.id, file, n]);
  }
}

for (const room of ROOMS) {
  const owner = PEOPLE[room.seats[0]!]!;
  const place = DISTRICTS.find((d) => d.id === owner.district)!;
  const saved = await one<{ id: string }>(
    pool,
    `insert into rooms (owner_id, title, topic, district, lat, lng, entry, capacity, closes_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, now() + make_interval(hours => $9)) returning id`,
    [ids[room.seats[0]!], room.title, room.topic, owner.district, place.lat, place.lng, room.entry, room.capacity, ROOM_RULES.lifetimeHours]);
  for (const seat of room.seats) {
    await pool.query(`insert into room_members (room_id, user_id, status, approved) values ($1, $2, 'in', true)`, [saved!.id, ids[seat]]);
  }
  for (const [seat, body] of room.lines) {
    await pool.query('insert into room_messages (room_id, sender_id, sender_name, body) values ($1, $2, $3, $4)', [saved!.id, ids[seat], PEOPLE[seat]!.name, body]);
  }
}
console.log(`${ids.length} kişi ve ${ROOMS.length} oda hazır. Herhangi bir numarayla giriş yapabilirsin; kod ekranda görünür.`);
await pool.end();
