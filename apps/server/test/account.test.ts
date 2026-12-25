import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { config } from '../src/config.ts';
import { pool } from '../src/db.ts';
import { call, live, login, nextPhone, person, profile, uploadPhoto, useApp } from './helpers.ts';

useApp();

describe('giriş', () => {
  test('kod tek kullanımlıktır ve beş yanlıştan sonra geçersizdir', async () => {
    const phone = nextPhone();
    const { body } = await call('POST', '/auth/code', undefined, { phone: `0${phone}` });
    const wrong = body.devCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) expect((await call('POST', '/auth/verify', undefined, { phone, code: wrong })).status).toBe(400);
    expect((await call('POST', '/auth/verify', undefined, { phone, code: body.devCode })).status).toBe(200);
    expect((await call('POST', '/auth/verify', undefined, { phone, code: body.devCode })).status).toBe(400);

    const other = nextPhone();
    const second = (await call('POST', '/auth/code', undefined, { phone: other })).body.devCode;
    for (let i = 0; i < 5; i++) await call('POST', '/auth/verify', undefined, { phone: other, code: second === wrong ? '222222' : wrong });
    expect((await call('POST', '/auth/verify', undefined, { phone: other, code: second })).status).toBe(400);
  });

  test('art arda kod istenemez, geçersiz numara reddedilir', async () => {
    const phone = nextPhone();
    expect((await call('POST', '/auth/code', undefined, { phone })).status).toBe(200);
    expect((await call('POST', '/auth/code', undefined, { phone })).status).toBe(429);
    expect((await call('POST', '/auth/code', undefined, { phone: '2121234567' })).status).toBe(400);
  });

  test('çıkış yapan oturum artık çalışmaz', async () => {
    const token = await login(nextPhone());
    expect((await call('GET', '/me', token)).status).toBe(200);
    await call('POST', '/auth/logout', token);
    expect((await call('GET', '/me', token)).status).toBe(401);
    expect((await call('GET', '/me')).status).toBe(401);
  });
});

describe('profil', () => {
  test('18 yaş altı ve fotoğrafsız kayıt tamamlanamaz', async () => {
    const token = await login(nextPhone());
    expect((await call('PUT', '/me', token, profile())).body.error).toMatch(/fotoğraf/);
    await uploadPhoto(token);
    const year = new Date().getFullYear() - 17;
    expect((await call('PUT', '/me', token, profile({ birthdate: `${year}-01-01` }))).status).toBe(403);
    expect((await call('GET', '/rooms', token)).status).toBe(403);
    expect((await call('PUT', '/me', token, profile())).body.onboarded).toBe(true);
  });

  test('doğum tarihi sonradan değişmez, son fotoğraf silinemez', async () => {
    const { token } = await person('Ada');
    expect((await call('PUT', '/me', token, profile({ birthdate: '1990-01-01' }))).status).toBe(400);
    const me = (await call('GET', '/me', token)).body;
    expect((await call('DELETE', `/me/photos/${me.photos[0].id}`, token)).status).toBe(400);
  });

  test('yüklenen fotoğraftan konum bilgisi silinir, bozuk dosya reddedilir', async () => {
    const token = await login(nextPhone());
    const image = await sharp({ create: { width: 90, height: 60, channels: 3, background: 'red' } })
      .withExif({ IFD3: { GPSLatitude: '41/1 0/1 0/1' } }).jpeg().toBuffer();
    expect((await sharp(image).metadata()).exif).toBeDefined();
    const { body } = await uploadPhoto(token, image);
    const saved = await readFile(`${config.uploadDir}/${body.photos[0].url.split('/').pop()}`);
    const meta = await sharp(saved).metadata();
    expect(meta.exif).toBeUndefined();
    expect([meta.width, meta.height]).toEqual([1080, 1440]);
    expect((await uploadPhoto(token, Buffer.from('merhaba'))).status).toBe(400);
  });

  test('en fazla altı fotoğraf, ilk fotoğraf seçilebilir', async () => {
    const token = await login(nextPhone());
    const results = await Promise.all(Array.from({ length: 8 }, () => uploadPhoto(token)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(6);
    const photos = (await call('GET', '/me', token)).body.photos;
    const after = (await call('POST', `/me/photos/${photos[3].id}/first`, token)).body.photos;
    expect(after[0].id).toBe(photos[3].id);
  });

  test('hesap silinince oda kapanır, eşleşme kalkar', async () => {
    const [a, b] = [await person('Ada'), await person('Bora')];
    await call('POST', '/swipes', a.token, { userId: b.id, kind: 'like' });
    await call('POST', '/swipes', b.token, { userId: a.id, kind: 'like' });
    const { id } = (await call('POST', '/rooms', a.token, { title: 'Kapanacak', topic: 'sohbet', district: 'moda', entry: 'open', capacity: 4 })).body;
    await call('POST', `/rooms/${id}/join`, b.token);
    const phone = await live(b.token);
    expect((await call('DELETE', '/me', a.token)).status).toBe(200);
    expect((await phone.waitFor('room_left')).reason).toBe('closed');
    await phone.waitFor('unmatch');
    expect((await call('GET', '/me', a.token)).status).toBe(401);
    expect((await call('GET', '/matches', b.token)).body).toEqual([]);
    expect((await pool.query('select 1 from photos where user_id = $1', [a.id])).rowCount).toBe(0);
  });
});
