import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { config } from '../src/config.ts';
import { pool } from '../src/db.ts';
import { forgetRejectedPhotos } from '../src/review.ts';
import { admin, call, live, login, nextPhone, person, profile, uploadPhoto, useApp } from './helpers.ts';

useApp();
afterEach(() => { config.photoReview = 'before'; });

const me = async (token: string) => (await call('GET', '/me', token)).body;
const names = async (token: string) => (await call('GET', '/discover', token)).body.map((p: any) => p.name);
const queue = async () => (await admin('isler')).body.photos;
const decide = (...photos: { id: string; rule: string | null }[]) => admin('fotograflar', { photos });
const exists = (url: string) => access(join(config.uploadDir, url.split('/').at(-1)!)).then(() => true, () => false);

/** Fotoğrafı henüz onaylanmamış kişi. */
async function newcomer(name: string) {
  const token = await login(nextPhone());
  await uploadPhoto(token);
  const { body } = await call('PUT', '/me', token, profile({ name }));
  return { token, id: body.id as string, photo: body.photos[0] };
}

test('yeni kişi fotoğrafı onaylanana kadar kimseye çıkmaz ama herkesi görür', async () => {
  const ada = await person('Ada');
  const yeni = await newcomer('Yeni');
  expect(yeni.photo).toMatchObject({ status: 'waiting', rule: null });
  expect(await names(yeni.token)).toEqual(['Ada']);
  expect(await names(ada.token)).toEqual([]);
  await call('POST', '/swipes', yeni.token, { userId: ada.id, kind: 'like' });
  expect((await call('GET', '/likes', ada.token)).body.items).toEqual([]);

  const [mine, theirs] = [await live(yeni.token), await live(ada.token)];
  expect(await queue()).toMatchObject([{ id: yeni.id, name: 'Yeni', photos: [{ id: yeni.photo.id, shown: false }] }]);
  expect((await decide({ id: yeni.photo.id, rule: null })).status).toBe(200);
  await mine.waitFor('me');
  await theirs.waitFor('liked');
  expect(await queue()).toEqual([]);
  expect((await me(yeni.token)).photos[0].status).toBe('ok');
  expect(await names(ada.token)).toEqual(['Yeni']);
  expect((await call('GET', '/likes', ada.token)).body.items).toHaveLength(1);
});

test('onaylı kişinin yeni fotoğrafı eşleşme, oda ve profilde de beklerken görünmez', async () => {
  const [ada, bora] = [await person('Ada'), await person('Bora')];
  const old = (await me(bora.token)).photos[0];
  const added = (await uploadPhoto(bora.token)).body.photos[1];
  await call('POST', `/me/photos/${added.id}/first`, bora.token);
  await call('POST', '/swipes', ada.token, { userId: bora.id, kind: 'like' });
  await call('POST', '/swipes', bora.token, { userId: ada.id, kind: 'like' });
  await call('POST', '/rooms', bora.token, { title: 'Masa', topic: 'sohbet', district: 'moda', entry: 'open', capacity: 4 });
  const seen = async () => [
    (await call('GET', '/matches', ada.token)).body[0].person.photo,
    (await call('GET', '/rooms', ada.token)).body[0].seats[0].photo,
    ...(await call('GET', `/people/${bora.id}`, ada.token)).body.photos.map((p: any) => p.url),
  ];
  expect(await seen()).toEqual([old.url, old.url, old.url]);
  await decide({ id: added.id, rule: null });
  expect(await seen()).toEqual([added.url, added.url, added.url, old.url]);
});

test('uygun bulunmayan fotoğraf kaybolur, sahibi nedenini görür, bağlantısı ölür, bir hafta sonra silinir', async () => {
  const [ada, bora] = [await person('Ada'), await person('Bora')];
  const [photo] = (await me(bora.token)).photos;
  expect((await decide({ id: photo.id, rule: 'uydurma' })).status).toBe(400);
  await decide({ id: photo.id, rule: 'nudity' });
  expect(await names(ada.token)).toEqual([]);
  const [removed] = (await me(bora.token)).photos;
  expect(removed).toMatchObject({ id: photo.id, status: 'rejected', rule: 'nudity' });
  expect([await exists(photo.url), await exists(removed.url)]).toEqual([false, true]);
  expect((await call('PUT', '/me', bora.token, profile({ name: 'Bora' }))).status).toBe(200);

  await forgetRejectedPhotos();
  expect((await me(bora.token)).photos).toHaveLength(1);
  await pool.query(`update photos set reviewed_at = now() - interval '8 days'`);
  await forgetRejectedPhotos();
  expect((await me(bora.token)).photos).toEqual([]);
  expect((await me(ada.token)).photos).toHaveLength(1);
  expect(await exists(removed.url)).toBe(false);
});

test('kaldırılan fotoğraf silinebilir, son geçerli fotoğraf silinemez', async () => {
  const ada = await person('Ada');
  const [first] = (await me(ada.token)).photos;
  const second = (await uploadPhoto(ada.token)).body.photos[1];
  await decide({ id: second.id, rule: 'contact' });
  expect((await call('DELETE', `/me/photos/${first.id}`, ada.token)).status).toBe(400);
  expect((await call('DELETE', `/me/photos/${second.id}`, ada.token)).body.photos).toHaveLength(1);
  expect((await decide({ id: second.id, rule: null })).status).toBe(200);
});

test('kaydını bitirmemiş kişi yalnızca kaldırılmış fotoğrafla giremez', async () => {
  const token = await login(nextPhone());
  const [photo] = (await uploadPhoto(token)).body.photos;
  await decide({ id: photo.id, rule: 'child' });
  expect((await call('PUT', '/me', token, profile())).status).toBe(400);
  await uploadPhoto(token);
  expect((await call('PUT', '/me', token, profile())).status).toBe(200);
});

test('sonradan inceleme seçilirse fotoğraf hemen görünür ama yine sıraya girer', async () => {
  config.photoReview = 'after';
  const ada = await person('Ada');
  const yeni = await newcomer('Yeni');
  expect(yeni.photo.status).toBe('ok');
  expect(await names(ada.token)).toEqual(['Yeni']);
  expect(await queue()).toMatchObject([{ id: yeni.id, photos: [{ shown: true }] }]);
});

test('şikâyetten tek fotoğraf kaldırılır, sıradan hesap kapatılır', async () => {
  const [ada, bora] = [await person('Ada'), await person('Bora')];
  await call('POST', '/reports', ada.token, { userId: bora.id, reason: 'nudity' });
  const [report] = (await admin('isler')).body.reports;
  expect(report.shown).toHaveLength(1);
  await decide({ id: report.shown[0].id, rule: 'nudity' });
  expect((await admin('isler')).body.reports[0].shown).toEqual([]);

  const yeni = await newcomer('Yeni');
  expect((await admin(`hesap/${yeni.id}`, { rule: 'underage' })).status).toBe(200);
  expect((await me(yeni.token)).closed.rule).toBe('underage');
  expect(await queue()).toEqual([]);
  expect((await admin('fotograflar', { photos: [{ id: yeni.photo.id, rule: null }] }, 'yanlis')).status).toBe(401);
});
