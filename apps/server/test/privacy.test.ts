import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { expect, test } from 'vitest';
import { config } from '../src/config.ts';
import { pool } from '../src/db.ts';
import { forgetOldMatches } from '../src/matches.ts';
import { admin, approve, call, file, live, login, nextPhone, person, profile, upload, uploadPhoto, useApp } from './helpers.ts';

useApp();
type Person = Awaited<ReturnType<typeof person>>;
const swipe = (from: Person, to: Person, kind = 'like') => call('POST', '/swipes', from.token, { userId: to.id, kind });
const undo = async (who: Person) => (await call('POST', '/swipes/undo', who.token)).body.person;
const openRoom = async (owner: Person, over: object = {}) =>
  (await call('POST', '/rooms', owner.token, { title: 'Gece sohbeti', topic: 'gece', district: 'moda', entry: 'open', capacity: 4, ...over })).body.id as string;
const filters = (over: object) => ({ filters: { minAge: 18, maxAge: 99, maxKm: 30, interestedIn: ['woman', 'man', 'nonbinary'], ...over } });
const image = (format: 'png' | 'jpeg' | 'webp' | 'avif' | 'gif') =>
  sharp({ create: { width: 60, height: 80, channels: 3, background: '#b3123f' } }).toFormat(format).toBuffer();

test('geçip geri alarak karşına çıkmayacak birinin profili açılmaz', async () => {
  const me = await person('Can', { gender: 'man' });
  const [onlyWomen, onlyOlder, hidden, open] = [
    await person('Ada', filters({ interestedIn: ['woman'] })), await person('Ece', filters({ minAge: 60 })), await person('Naz'), await person('Defne')];
  await pool.query('update photos set shown = false where user_id = $1', [hidden.id]);
  for (const other of [onlyWomen, onlyOlder, hidden]) {
    await swipe(me, other, 'pass');
    expect(await undo(me)).toBeNull();
  }
  // Seni geçmiş olması yanıttan anlaşılmaz.
  await swipe(open, me, 'pass');
  await swipe(me, open, 'pass');
  expect(await undo(me)).toMatchObject({ name: 'Defne' });
});

test('ayrıldıktan sonra yeni fotoğraf ve profil görünmez', async () => {
  const [a, b] = [await person('Ada'), await person('Bora')];
  await swipe(a, b);
  const match = (await swipe(b, a)).body.match.id;
  await call('DELETE', `/matches/${match}`, a.token);
  const before = (await call('GET', '/me', a.token)).body.photos[0].url;
  const added = (await uploadPhoto(a.token)).body.photos[1];
  await approve(a.id);
  await call('POST', `/me/photos/${added.id}/first`, a.token);
  expect((await call('GET', '/matches/ended', b.token)).body[0].person.photo).toBe(before);
  // Eşleşme kaydı silindikten sonra da geri alma profili açmaz.
  await pool.query(`update matches set ended_at = now() - interval '31 days'`);
  await forgetOldMatches();
  await swipe(b, a, 'pass');
  expect(await undo(b)).toBeNull();
});

test('oturmak isteyenin profilini yalnızca oda sahibi açar', async () => {
  const [owner, guest, asker] = [await person('Ada'), await person('Bora'), await person('Can')];
  const room = await openRoom(owner, { entry: 'approval' });
  await call('POST', `/rooms/${room}/join`, guest.token);
  await call('POST', `/rooms/${room}/requests/${guest.id}`, owner.token, { accept: true });
  await call('POST', `/rooms/${room}/join`, guest.token);
  await call('POST', `/rooms/${room}/join`, asker.token);
  expect((await call('GET', `/people/${asker.id}`, owner.token)).status).toBe(200);
  expect((await call('GET', `/people/${asker.id}`, guest.token)).status).toBe(404);
  expect((await call('GET', `/people/${guest.id}`, owner.token)).status).toBe(200);
});

test('çıkış yapan oturumun canlı bağlantısı kapanır, öteki cihaz açık kalır', async () => {
  const phone = nextPhone();
  const first = await login(phone);
  await approve((await uploadPhoto(first)).body.id);
  const a = { token: first, name: 'Ada', id: (await call('PUT', '/me', first, profile())).body.id as string };
  await pool.query(`update login_codes set sent_at = now() - interval '1 minute'`);
  const second = await login(phone);
  const b = await person('Bora');
  const [left, stays] = [await live(first), await live(second)];
  await call('POST', '/auth/logout', first);
  await swipe(b, a);
  await stays.waitFor('liked');
  expect(left.events.map((e) => e.type)).not.toContain('liked');
});

test('hesap silinince numara, odalardaki adı ve dosyaları kalmaz', async () => {
  const [a, b] = [await person('Ada'), await person('Bora')];
  const room = await openRoom(b);
  await call('POST', `/rooms/${room}/join`, a.token);
  await call('POST', `/rooms/${room}/messages`, a.token, { body: 'selam' });
  const photo = (await call('GET', '/me', a.token)).body.photos[0].url;
  const { phone } = (await call('GET', '/me', a.token)).body;
  await call('DELETE', '/me', a.token);
  expect((await pool.query('select body from room_messages')).rows.map((r) => r.body)).toEqual(['Bora masaya oturdu']);
  expect((await pool.query('select 1 from login_codes where phone = $1', [phone])).rowCount).toBe(0);
  expect((await file(photo)).status).toBe(404);
});

test('numarasını kapatan kişi hesabını silse de numarası kapalı kalır', async () => {
  const phone = nextPhone();
  const token = await login(phone);
  await pool.query('update login_codes set stopped_at = now()');
  await call('DELETE', '/me', token);
  expect((await call('POST', '/auth/code', undefined, { phone })).status).toBe(403);
});

test('sonuçlanan fotoğraf başvurusunun e-postası 30 gün sonra silinir', async () => {
  await upload('/photo-claims', await image('png'), { contact: 'biri@example.com' });
  await upload('/photo-claims', await image('png'), { contact: 'oteki@example.com' });
  const claims = (await admin('isler')).body.claims;
  await admin(`fotograf/${claims[0].id}`, { closeIds: [] });
  await pool.query(`update photo_claims set resolved_at = resolved_at - interval '31 days', created_at = created_at - interval '90 days'`);
  await forgetOldMatches();
  expect((await pool.query('select contact from photo_claims')).rows).toEqual([{ contact: 'oteki@example.com' }]);
});

test('yalnızca fotoğraf türleri açılır, reddedilen dosya diskte kalmaz', async () => {
  const token = await login(nextPhone());
  for (const format of ['png', 'jpeg', 'webp', 'avif', 'gif'] as const) expect((await uploadPhoto(token, await image(format))).status).toBe(200);
  const before = await readdir(config.uploadDir);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="80"><rect width="60" height="80" fill="red"/></svg>';
  expect((await uploadPhoto(token, Buffer.from(svg))).status).toBe(400);
  // Küçük dosya, dev görüntü.
  const huge = await sharp({ create: { width: 12_000, height: 12_000, channels: 3, background: '#fff' } }).png().toBuffer();
  expect((await uploadPhoto(token, huge)).status).toBe(400);
  expect(await readdir(config.uploadDir)).toEqual(before);
});

test('fotoğraf ara sunucularda saklanmaz, sayfalar başka siteye gömülmez', async () => {
  const a = await person('Ada');
  const { headers } = await file((await call('GET', '/me', a.token)).body.photos[0].url);
  expect(headers['cache-control']).toContain('private');
  expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff' });
  expect((await file('/yonetim')).headers).toMatchObject({ 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });
});

test('yayında kısa yönetim anahtarıyla sunucu açılmaz', async () => {
  const start = (key: string) => promisify(execFile)(process.execPath, ['-e', `import(${JSON.stringify(new URL('../src/config.ts', import.meta.url).href)})`], {
    env: { ...process.env, NODE_ENV: 'production', ADMIN_KEY: key, PUBLIC_URL: 'https://x.test', PASSKEY_DOMAIN: 'x.test', PASSKEY_ORIGINS: 'https://x.test', LIVEKIT_API_KEY: 'k', LIVEKIT_API_SECRET: 's' },
  }).then(() => 'açıldı', (error) => String(error.stderr));
  expect(await start('kisa')).toContain('ADMIN_KEY en az 24');
  expect(await start('x'.repeat(24))).toBe('açıldı');
});
