// Ayrı ayrı yazılmış parçaların birlikte uyması gereken kurallar.
import type { Candidate } from '@wimble/shared';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import sharp from 'sharp';
import { pool } from '../src/db.ts';
import type { PushMessage } from '../src/expo.ts';
import { startNotices, tellLikes } from '../src/notices.ts';
import { makeDailyPairs } from '../src/ranking.ts';
import { admin, call, login, nextPhone, person, profile, uploadPhoto, useApp } from './helpers.ts';

useApp();
let sent: PushMessage[] = [];
let stop = () => {};
beforeAll(() => {
  stop = startNotices({ send: async (list) => { sent.push(...list); return list.map(() => ({ status: 'ok', id: crypto.randomUUID() })); }, receipts: async () => ({}) }, () => {});
});
afterAll(() => stop());
beforeEach(() => { sent = []; });

const NOON = new Date('2026-12-26T09:00:00Z');
const deck = async (token: string): Promise<Candidate[]> => (await call('GET', '/discover', token)).body;
const decide = (id: string, rule: string | null) => admin('fotograflar', { photos: [{ id, rule }] });
const photosOf = async (token: string) => (await call('GET', '/me', token)).body.photos as { id: string }[];
/** Fotoğrafı onay bekleyen kişi. */
async function newcomer(name: string, over: object = {}) {
  const token = await login(nextPhone());
  await uploadPhoto(token);
  const { body } = await call('PUT', '/me', token, profile({ name, ...over }));
  return { token, id: body.id as string, photo: body.photos[0].id as string };
}

test('fotoğrafı onaylanmamış kişi günün eşleşmesi olmaz, filtre önerisinde de sayılmaz', async () => {
  const ada = await person('Ada');
  await newcomer('Yakın');
  await newcomer('Uzak', { district: 'ankara' });
  expect(await makeDailyPairs()).toBe(0);
  expect(await deck(ada.token)).toEqual([]);
  expect((await call('GET', '/discover/widen', ada.token)).body.widen).toBeNull();
});

test('günün eşleşmesinin tek fotoğrafı kaldırılınca karşı tarafta görünmez', async () => {
  const [ada, bora] = [await person('Ada'), await person('Bora')];
  expect(await makeDailyPairs()).toBe(1);
  expect((await deck(ada.token)).map((p) => p.name)).toEqual(['Bora']);
  await decide((await photosOf(bora.token))[0]!.id, 'nudity');
  expect(await deck(ada.token)).toEqual([]);
});

test('onay beklerken gönderilen beğeni, bildirimi onaydan sonra getirir', async () => {
  const me = await person('Ben');
  await call('PUT', '/me/device', me.token, { token: 'ExponentPushToken[Ben]' });
  const yeni = await newcomer('Yeni');
  await call('POST', '/swipes', yeni.token, { userId: me.id, kind: 'like' });
  await pool.query(`update swipes set created_at = now() - interval '10 hours'`);
  await pool.query(`update users set likes_told_at = now() - interval '11 hours'`);
  await tellLikes(NOON);
  expect(sent).toEqual([]);

  // Bu arada başka bir beğeni bildirilir; bekleyeninki onunla birlikte geçmiş sayılmamalı.
  await pool.query(`update users set likes_told_at = now() - interval '4 hours'`);
  await decide(yeni.photo, null);
  await tellLikes(NOON);
  expect(sent.map((m) => m.body)).toEqual(['Biri seni beğendi']);
  // Sonradan eklediği fotoğraf onaylanınca aynı beğeni yeniden bildirilmez.
  sent = [];
  const extra = (await uploadPhoto(yeni.token)).body.photos[1].id;
  await pool.query(`update users set seen_from = seen_from - interval '5 hours', likes_told_at = now() - interval '4 hours'`);
  await decide(extra, null);
  await tellLikes(NOON);
  expect(sent).toEqual([]);
});

test('çalıntı fotoğraf kaldırılınca asıl sahibi şüpheliler listesinde kalmaz', async () => {
  const face = await sharp({ create: { width: 60, height: 80, channels: 3, background: '#fff' } })
    .composite([{ input: { create: { width: 30, height: 36, channels: 3, background: '#000' } }, left: 5, top: 12 }]).png().toBuffer();
  const [ada, sahte] = [await person('Ada'), await person('Sahte')];
  const suspects = async () => (await admin('isler')).body.suspects.map((s: { name: string }) => s.name).sort();
  await pool.query('delete from photos where user_id = any($1)', [[ada.id, sahte.id]]);
  for (const who of [ada, sahte]) await uploadPhoto(who.token, face);
  expect(await suspects()).toEqual(['Ada', 'Sahte']);
  await decide((await photosOf(sahte.token))[0]!.id, 'someone_else');
  expect(await suspects()).toEqual([]);
});
