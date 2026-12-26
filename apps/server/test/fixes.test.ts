import { once } from 'node:events';
import { describe, expect, test, vi } from 'vitest';
import sharp from 'sharp';
import WebSocket from 'ws';
import { buildApp } from '../src/app.ts';
import { forgetSignIns } from '../src/auth.ts';
import { config } from '../src/config.ts';
import { pool, transaction } from '../src/db.ts';
import { admin, call, live, login, nextPhone, person, profile, socketUrl, upload, uploadPhoto, useApp } from './helpers.ts';

useApp();
type Person = Awaited<ReturnType<typeof person>>;
const swipe = (from: Person, to: Person, kind = 'like') => call('POST', '/swipes', from.token, { userId: to.id, kind });
async function couple(): Promise<[Person, Person, string]> {
  const [a, b] = [await person('Ada'), await person('Bora')];
  await swipe(a, b);
  return [a, b, (await swipe(b, a)).body.match.id];
}
const openRoom = async (owner: Person, over: object = {}) =>
  (await call('POST', '/rooms', owner.token, { title: 'Gece sohbeti', topic: 'gece', district: 'moda', entry: 'open', capacity: 4, ...over })).body.id as string;
const kindOf = async (from: Person, to: Person) =>
  (await pool.query('select kind, source from swipes where from_id = $1 and to_id = $2', [from.id, to.id])).rows[0];

describe('biten eşleşme', () => {
  test('karşı taraf yeniden beğenince bitirene sorulmadan eşleşme kurulmaz', async () => {
    const [a, b, match] = await couple();
    await call('DELETE', `/matches/${match}`, a.token);
    expect((await swipe(b, a)).body.match).toBeNull();
    const room = await openRoom(a);
    await call('POST', `/rooms/${room}/join`, b.token);
    expect((await call('POST', `/rooms/${room}/members/${a.id}/like`, b.token)).body.match).toBeNull();
    // Bitiren kişi kendisi isterse yeniden eşleşirler.
    expect((await swipe(a, b)).body.match).not.toBeNull();
  });

  test('vedalaşan için de böyledir', async () => {
    const [a, b, match] = await couple();
    await call('POST', `/matches/${match}/farewell`, a.token, { id: 'thanks' });
    await call('DELETE', `/matches/${match}`, b.token);
    expect((await swipe(b, a)).body.match).toBeNull();
  });

  test('kaydırma geri alınarak ayrılıktan dönülemez', async () => {
    const [a, , match] = await couple();
    await call('DELETE', `/matches/${match}`, a.token);
    expect((await call('POST', '/swipes/undo', a.token)).status).toBe(409);
  });
});

describe('beğeni', () => {
  test('odadan gelen gizli beğeni süper beğeniyi silmez, hakkı geri vermez', async () => {
    const [a, b] = [await person('Ada'), await person('Bora')];
    await swipe(a, b, 'super');
    const room = await openRoom(a);
    await call('POST', `/rooms/${room}/join`, b.token);
    const liked = await call('POST', `/rooms/${room}/members/${b.id}/like`, a.token);
    expect(liked.body.superLikesLeft).toBe(2);
    expect(await kindOf(a, b)).toEqual({ kind: 'super', source: 'swipe' });
    expect((await call('GET', '/likes', b.token)).body.items).toHaveLength(1);
  });

  test('gizli beğeni sonradan açıkça beğenilirse Beğenenler’e düşer', async () => {
    const [a, b] = [await person('Ada'), await person('Bora')];
    const room = await openRoom(a);
    await call('POST', `/rooms/${room}/join`, b.token);
    await call('POST', `/rooms/${room}/members/${b.id}/like`, a.token);
    expect((await call('GET', '/likes', b.token)).body.items).toEqual([]);
    await swipe(a, b);
    expect((await call('GET', '/likes', b.token)).body.items).toHaveLength(1);
  });

  test('yinelenen süper beğeni ikinci hak istemez', async () => {
    const me = await person('Ben');
    const others = [await person('Ada'), await person('Bora'), await person('Can')];
    for (const o of others) await swipe(me, o, 'super');
    expect(await swipe(me, others[2]!, 'super')).toMatchObject({ status: 200, body: { superLikesLeft: 0 } });
  });

  test('geri alma yalnızca ekrandaki kişi içinse çalışır', async () => {
    const [me, a, b] = [await person('Ben'), await person('Ada'), await person('Bora')];
    await swipe(me, a, 'pass');
    await swipe(me, b, 'pass');
    expect((await call('POST', '/swipes/undo', me.token, { userId: a.id })).status).toBe(409);
    expect(await kindOf(me, b)).toBeDefined();
    expect((await call('POST', '/swipes/undo', me.token, { userId: b.id })).body.person.name).toBe('Bora');
  });
});

describe('profil', () => {
  test('sığmayan fotoğraf onay işaretini düşürmez', async () => {
    const a = await person('Ada');
    for (let i = 0; i < 5; i++) await uploadPhoto(a.token);
    await pool.query('update users set verified_at = now()');
    expect((await uploadPhoto(a.token)).status).toBe(400);
    expect((await call('GET', '/me', a.token)).body.verified).toBe(true);
  });

  test('yinelenen ilgi alanı teke iner, aynı soru iki kez yanıtlanmaz, boş karakter 500 vermez', async () => {
    const a = await person('Ada');
    expect((await call('PUT', '/me', a.token, profile({ interests: ['Kahve', 'Kahve', 'Caz'].slice(0, 2) }))).body.interests).toEqual(['Kahve']);
    const { id } = (await import('@wimble/shared')).PROMPTS[0]!;
    expect((await call('PUT', '/me', a.token, profile({ prompts: [{ id, answer: 'x' }, { id, answer: 'y' }] }))).status).toBe(400);
    expect((await call('PUT', '/me', a.token, profile({ bio: 'a\0b' }))).status).toBe(400);
    expect((await call('PUT', '/me', a.token, profile({ prompts: [{ id, answer: 'a\0b' }] }))).status).toBe(400);
  });

  test('üst üste binen selfie yüklemeleri hata vermez, karar bakılan selfie içindir', async () => {
    const a = await person('Ada');
    const image = await sharp({ create: { width: 60, height: 80, channels: 3, background: '#123456' } }).png().toBuffer();
    const send = () => upload('/me/selfie', image, { pose: 'peace' }, a.token);
    expect((await Promise.all([send(), send(), send()])).map((r) => r.status)).toEqual([200, 200, 200]);
    const [seen] = (await admin('isler')).body.selfies;
    expect((await admin('isler')).body.selfies).toHaveLength(1);
    await send();
    expect((await admin(`selfie/${a.id}`, { accept: true, file: seen.file })).status).toBe(404);
    expect((await call('GET', '/me', a.token)).body).toMatchObject({ verified: false, selfie: 'waiting' });
    expect((await admin(`dosya/${seen.file}`)).status).toBe(404);
  });
});

describe('oda izni', () => {
  test('bekleyen ve kabul edilen istek listede görünür', async () => {
    const [a, b] = [await person('Ada'), await person('Bora')];
    const id = await openRoom(a, { entry: 'approval' });
    const mine = async () => (await call('GET', '/rooms', b.token)).body[0].mine;
    expect(await mine()).toBeNull();
    await call('POST', `/rooms/${id}/join`, b.token);
    expect(await mine()).toBe('pending');
    await call('POST', `/rooms/${id}/leave`, b.token);
    expect(await mine()).toBeNull();
    await call('POST', `/rooms/${id}/join`, b.token);
    await call('POST', `/rooms/${id}/requests/${b.id}`, a.token, { accept: true });
    expect(await mine()).toBe('approved');
    await call('POST', `/rooms/${id}/join`, b.token);
    await call('POST', `/rooms/${id}/leave`, b.token);
    expect(await mine()).toBe('approved');
  });

  test('engellenen ya da hesabını silen kişinin isteği sahibin önünden kalkar', async () => {
    const [a, b, c] = [await person('Ada'), await person('Bora'), await person('Can')];
    const id = await openRoom(a, { entry: 'approval' });
    const requests = async () => (await call('GET', `/rooms/${id}`, a.token)).body.requests.map((r: { name: string }) => r.name);
    await call('POST', `/rooms/${id}/join`, b.token);
    await call('POST', `/rooms/${id}/join`, c.token);
    expect(await requests()).toEqual(['Bora', 'Can']);
    const phone = await live(a.token);
    await call('POST', '/blocks', b.token, { userId: a.id });
    await phone.waitFor('room');
    expect(await requests()).toEqual(['Can']);
    phone.events.length = 0;
    await call('DELETE', '/me', c.token);
    await phone.waitFor('room');
    expect(await requests()).toEqual([]);
  });
});

describe('hesap kapatma', () => {
  test('ikinci kez kapatmak nedeni ve itirazı değiştirmez, eşleşene haber gider', async () => {
    const [a, b, match] = await couple();
    const other = await person('Can');
    const table = (await call('POST', `/matches/${match}/table`, a.token)).body.id;
    const phone = await live(a.token);
    for (const p of [a, other]) await call('POST', '/reports', other === p ? p.token : other.token, { userId: b.id, reason: 'spam' });
    const { reports } = (await admin('isler')).body;
    await admin(`sikayet/${reports[0].id}`, { close: true, rule: 'spam' });
    expect((await phone.waitFor('unmatch')).matchId).toBe(match);
    expect((await call('GET', `/rooms/${table}`, a.token)).status).toBe(403);
    await call('POST', '/me/appeal', b.token, { body: 'Yanlış' });
    await call('POST', '/reports', a.token, { userId: b.id, reason: 'fake' });
    const again = (await admin('isler')).body.reports[0];
    await admin(`sikayet/${again.id}`, { close: true, rule: 'fake' });
    expect((await call('GET', '/me', b.token)).body.closed).toMatchObject({ rule: 'spam', appeal: 'waiting' });
  });
});

describe('sunucu', () => {
  test('veritabanı aksarsa canlı bağlantı oturumu kapatmaz', async () => {
    const a = await person('Ada');
    const spy = vi.spyOn(pool, 'query').mockRejectedValueOnce(new Error('bağlantı yok') as never);
    const socket = new WebSocket(socketUrl());
    await once(socket, 'open');
    socket.send(a.token);
    expect((await once(socket, 'close'))[0]).toBe(1011);
    spy.mockRestore();
    const wrong = new WebSocket(socketUrl());
    await once(wrong, 'open');
    wrong.send('uydurma');
    expect((await once(wrong, 'close'))[0]).toBe(4001);
  });

  test('kopan bağlantı asıl hatayı gizlemez ve havuza dönmez', async () => {
    const work = transaction(async (db) => {
      await db.query('select pg_terminate_backend(pg_backend_pid())').catch(() => {});
      throw new Error('asıl hata');
    });
    await expect(work).rejects.toThrow('asıl hata');
    for (let i = 0; i < 12; i++) expect((await pool.query('select 1 as n')).rows[0].n).toBe(1);
  });

  test('yönetim anahtarı sınırsız denenemez, bozuk anahtar 500 vermez', async () => {
    expect((await admin('isler', undefined, '%E0%A4%A')).status).toBe(401);
    const statuses = [];
    for (let i = 0; i < 125; i++) statuses.push((await admin('isler', undefined, 'yanlis')).status);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThan(0);
    expect(new Set(statuses)).toEqual(new Set([401, 429]));
  });

  test('vekil arkasındakiler ayrı ayrı sayılır, vekil tanımlı değilse başlığa güvenilmez', async () => {
    const hits = async (trustProxy: string[] | false) => {
      const before = config.trustProxy;
      (config as { trustProxy: string[] | false }).trustProxy = trustProxy;
      const app = await buildApp({ sendCode: async () => {}, revealCode: true, rateLimit: 2 });
      (config as { trustProxy: string[] | false }).trustProxy = before;
      const codes = [];
      for (let i = 0; i < 3; i++) codes.push((await app.inject({ url: '/health', headers: { 'x-forwarded-for': `203.0.113.${i}` } })).statusCode);
      await app.close();
      return codes;
    };
    expect(await hits(['loopback'])).toEqual([200, 200, 200]);
    expect(await hits(false)).toEqual([200, 200, 429]);
  });

  test('süresi geçen giriş kayıtları silinir, kapatılan numara durur', async () => {
    const [a, b] = [nextPhone(), nextPhone()];
    const token = await login(a);
    await login(b);
    await pool.query(`update login_codes set sent_at = now() - interval '31 days'`);
    await pool.query(`update login_codes set stopped_at = now() where phone like $1`, [`%${b}`]);
    await pool.query(`update sessions set expires_at = now() - interval '1 second' where user_id = (select id from users where phone like $1)`, [`%${b}`]);
    await forgetSignIns();
    expect((await pool.query('select phone from login_codes')).rows.map((r) => r.phone.slice(-10))).toEqual([b]);
    expect((await pool.query('select 1 from sessions')).rowCount).toBe(1);
    expect((await call('GET', '/me', token)).status).toBe(200);
  });
});
