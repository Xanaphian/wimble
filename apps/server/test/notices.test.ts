import type { NoticeSettings } from '@wimble/shared';
import { afterAll, beforeAll, beforeEach, expect, onTestFinished, test } from 'vitest';
import { pool } from '../src/db.ts';
import type { PushGateway, PushMessage, Receipt, Ticket } from '../src/expo.ts';
import { checkReceipts, startNotices, tellLikes } from '../src/notices.ts';
import { admin, call, login, person, upload, useApp } from './helpers.ts';
import sharp from 'sharp';

const DELAY = 60;
let sent: PushMessage[] = [];
let answer: (message: PushMessage) => Ticket = () => ({ status: 'ok', id: crypto.randomUUID() });
let receipts: Record<string, Receipt> = {};
const push: PushGateway = {
  send: async (messages) => { sent.push(...messages); return messages.map(answer); },
  receipts: async (ids) => Object.fromEntries(ids.filter((id) => receipts[id]).map((id) => [id, receipts[id]!])),
};
useApp({ testPurchases: true });
let stop = () => {};
beforeAll(() => { stop = startNotices(push, () => {}, DELAY); });
afterAll(() => stop());
beforeEach(async () => {
  await pool.query('delete from push_tickets');
  sent = [];
  receipts = {};
  answer = () => ({ status: 'ok', id: crypto.randomUUID() });
});

const rest = (delay = DELAY) => new Promise((r) => setTimeout(r, delay + 120));
/** Beklenen bildirim gelene kadar bekler, sonra fazladan gelen var mı diye biraz daha. */
async function arrived(delay = DELAY) {
  await rest(delay);
  const list = sent;
  sent = [];
  return list;
}
/** Bu testte mesaj bildirimi daha uzun bekler; art arda istekler yavaş makinede de o süreye sığar. */
function patient(): number {
  const start = (delay: number) => {
    stop();
    stop = startNotices(push, () => {}, delay);
  };
  start(1_000);
  onTestFinished(() => start(DELAY));
  return 1_000;
}
const phone = (who: { name: string }) => `ExponentPushToken[${who.name}]`;
async function owner(name: string, over: object = {}) {
  const one = await person(name, over);
  expect((await call('PUT', '/me/device', one.token, { token: phone(one) })).status).toBe(200);
  return one;
}
const swipe = (token: string, userId: string, kind = 'like') => call('POST', '/swipes', token, { userId, kind });
async function matched(a: { token: string; id: string }, b: { token: string; id: string }): Promise<string> {
  await swipe(a.token, b.id);
  const { body } = await swipe(b.token, a.id);
  await arrived();
  return body.match.id;
}
const settings = (token: string, value: NoticeSettings) => call('PUT', '/me/notices', token, value);
const ALL: NoticeSettings = { on: ['message', 'match', 'like', 'room'], showText: false };
/** Beğenileri bir dakikadan eski gösterir, son haberi de saatler öncesine alır. */
const later = async (hours = 4) => {
  await pool.query(`update swipes set created_at = created_at - interval '2 minutes'`);
  await pool.query('update users set likes_told_at = likes_told_at - make_interval(hours => $1)', [hours]);
};
const NOON = new Date('2026-12-26T09:00:00Z');

test('mesaj bildiriminde ad yazar, metin ancak kişi açınca görünür', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  const match = await matched(me, ada);
  await call('POST', `/matches/${match}/messages`, ada.token, { body: 'Gizli bir cümle' });
  const [first, ...others] = await arrived();
  expect(others).toEqual([]);
  expect(first).toMatchObject({ to: phone(me), title: 'Ada', body: 'Sana yazdı', data: { to: 'chat', id: match }, channelId: 'message', badge: 1 });
  expect(JSON.stringify(first)).not.toContain('Gizli');

  await settings(me.token, { ...ALL, showText: true });
  await call('POST', `/matches/${match}/messages`, ada.token, { body: 'Görünen cümle' });
  expect(await arrived()).toMatchObject([{ title: 'Ada', body: 'Görünen cümle' }]);
});

test('art arda yazılanlar tek bildirim olur, o sırada okunan mesaj bildirilmez', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  const match = await matched(me, ada);
  const wait = patient();
  for (const body of ['bir', 'iki', 'üç']) await call('POST', `/matches/${match}/messages`, ada.token, { body });
  expect((await arrived(wait)).map((m) => m.body)).toEqual(['3 yeni mesaj']);
  await call('POST', `/matches/${match}/messages`, ada.token, { body: 'dört' });
  await call('POST', `/matches/${match}/read`, me.token);
  expect(await arrived(wait)).toEqual([]);
});

test('eşleşmede yalnızca ekran başında olmayan taraf bildirim alır', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  await swipe(me.token, ada.id);
  expect(await arrived()).toEqual([]);
  const { body } = await swipe(ada.token, me.id);
  expect(await arrived()).toMatchObject([{ to: phone(me), title: 'Yeni eşleşme', body: 'Ada ile eşleştiniz', data: { to: 'chat', id: body.match.id } }]);
});

test('beğeniler toplu gider ve kimden geldiğini hiçbir yerde yazmaz', async () => {
  const me = await owner('Ben');
  const people = [await person('Ada'), await person('Bora'), await person('Can')];
  await swipe(people[0]!.token, me.id);
  await swipe(people[1]!.token, me.id, 'super');
  await tellLikes(NOON);
  // Az önceki kaydırma geri alınabilir, hemen haber verilmez.
  expect(await arrived()).toEqual([]);
  await later();
  await tellLikes(NOON);
  const list = await arrived();
  expect(list).toMatchObject([{ to: phone(me), body: '2 kişi seni beğendi', data: { to: 'likes' }, sound: null }]);
  for (const secret of people.flatMap((p) => [p.name, p.id])) expect(JSON.stringify(list)).not.toContain(secret);

  // Aynı beğeni ikinci kez bildirilmez, yenisi de süre dolmadan gitmez.
  await pool.query(`update users set likes_told_at = now() - interval '1 hour'`);
  await swipe(people[2]!.token, me.id);
  await pool.query(`update swipes set created_at = now() - interval '2 minutes' where from_id = $1`, [people[2]!.id]);
  await tellLikes(NOON);
  expect(await arrived()).toEqual([]);
  await pool.query(`update users set likes_told_at = now() - interval '200 minutes'`);
  await pool.query(`update swipes set created_at = now() - interval '5 hours' where from_id <> $1`, [people[2]!.id]);
  await tellLikes(NOON);
  expect((await arrived()).map((m) => m.body)).toEqual(['Biri seni beğendi']);
});

test('ücretli pakette de beğeni bildirimi ad vermez, geceleri gitmez', async () => {
  const [me, ada] = [await owner('Ben'), await person('Ada')];
  await call('POST', '/me/plus', me.token, { pack: 'week' });
  await swipe(ada.token, me.id);
  await later();
  await tellLikes(new Date('2026-12-26T01:00:00Z'));
  expect(await arrived()).toEqual([]);
  await tellLikes(new Date('2026-12-26T06:00:00Z'));
  expect((await arrived()).map((m) => m.body)).toEqual(['Biri seni beğendi']);
});

test('odadan gizlice beğenen hiç bildirilmez; engellenen, yanıtlanan ve geri alınan da sayılmaz', async () => {
  const me = await owner('Ben');
  const [a, b, c, d] = [await person('Ada'), await person('Bora'), await person('Can'), await person('Defne')];
  const { id: room } = (await call('POST', '/rooms', me.token, { title: 'Masa', topic: 'sohbet', district: 'moda', entry: 'open', capacity: 4 })).body;
  await call('POST', `/rooms/${room}/join`, a.token);
  await call('POST', `/rooms/${room}/members/${me.id}/like`, a.token);
  await swipe(b.token, me.id);
  await call('POST', '/blocks', me.token, { userId: b.id });
  await swipe(c.token, me.id);
  await swipe(me.token, c.id, 'pass');
  await swipe(d.token, me.id);
  await call('POST', '/swipes/undo', d.token);
  await later();
  await tellLikes(NOON);
  expect(await arrived()).toEqual([]);
});

test('masa bildirimleri: istek, kabul ve iki kişilik masa', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  const { id: room } = (await call('POST', '/rooms', me.token, { title: 'Plak gecesi', topic: 'sohbet', district: 'moda', entry: 'approval', capacity: 4 })).body;
  await call('POST', `/rooms/${room}/join`, ada.token);
  expect(await arrived()).toMatchObject([{ to: phone(me), title: 'Plak gecesi', body: 'Ada masana oturmak istiyor', data: { to: 'room', id: room } }]);
  // Vazgeçip yeniden istemek ikinci bildirimi doğurmaz.
  await call('POST', `/rooms/${room}/leave`, ada.token);
  await call('POST', `/rooms/${room}/join`, ada.token);
  expect(await arrived()).toEqual([]);
  await call('POST', `/rooms/${room}/requests/${ada.id}`, me.token, { accept: true });
  expect(await arrived()).toMatchObject([{ to: phone(ada), title: 'Plak gecesi', body: 'İsteğin kabul edildi, yerin hazır' }]);

  const match = await matched(me, ada);
  await call('POST', `/matches/${match}/table`, me.token);
  expect(await arrived()).toMatchObject([{ to: phone(ada), title: 'Ben', ttl: 600, data: { to: 'chat', id: match } }]);
});

test('kapatılan tür gelmez, ötekiler gelir', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  expect((await call('GET', '/me/notices', me.token)).body).toEqual(ALL);
  expect((await settings(me.token, { on: ['message'], showText: false })).body).toEqual({ on: ['message'], showText: false });
  const match = (await swipe(me.token, ada.id), await swipe(ada.token, me.id)).body.match.id;
  expect(await arrived()).toEqual([]);
  await call('POST', `/matches/${match}/messages`, ada.token, { body: 'selam' });
  expect(await arrived()).toHaveLength(1);
  expect((await call('PUT', '/me/notices', me.token, { on: ['hepsi'], showText: false })).status).toBe(400);
});

test('adres oturuma bağlıdır: çıkışta, izin geri alınınca ve telefon el değiştirince susar', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  const match = await matched(me, ada);
  const write = (body: string) => call('POST', `/matches/${match}/messages`, ada.token, { body });
  // Aynı telefonda başka bir hesaba geçildi.
  const other = await person('Cem');
  await call('PUT', '/me/device', other.token, { token: phone(me) });
  await write('bir');
  expect(await arrived()).toEqual([]);
  await call('PUT', '/me/device', me.token, { token: 'ExpoPushToken[yeni]' });
  await call('PUT', '/me/device', me.token, { token: 'ExpoPushToken[daha-yeni]' });
  await write('iki');
  expect((await arrived()).map((m) => m.to)).toEqual(['ExpoPushToken[daha-yeni]']);
  await call('PUT', '/me/device', me.token, { token: null });
  await write('üç');
  expect(await arrived()).toEqual([]);
  await call('PUT', '/me/device', me.token, { token: phone(me) });
  await call('POST', '/auth/logout', me.token);
  await write('dört');
  expect(await arrived()).toEqual([]);
  expect((await call('PUT', '/me/device', other.token, { token: 'https://kotu.example' })).status).toBe(400);
  expect((await call('PUT', '/me/device', undefined, { token: phone(me) })).status).toBe(401);
});

test('uygulaması silinen telefonun adresi silinir', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  const match = await matched(me, ada);
  const devices = async () => (await pool.query('select token from devices order by token')).rows.map((r) => r.token);
  await pool.query('delete from push_tickets');
  answer = () => ({ status: 'ok', id: 'bilet-1' });
  await call('POST', `/matches/${match}/messages`, ada.token, { body: 'selam' });
  await arrived();
  receipts = { 'bilet-1': { status: 'error', details: { error: 'DeviceNotRegistered' } } };
  // Sonuç on beş dakikadan önce sorulmaz.
  await checkReceipts();
  expect(await devices()).toEqual([phone(ada), phone(me)]);
  await pool.query(`update push_tickets set check_at = now()`);
  await checkReceipts();
  expect(await devices()).toEqual([phone(ada)]);
  expect((await pool.query('select 1 from push_tickets')).rowCount).toBe(0);

  answer = () => ({ status: 'error', details: { error: 'DeviceNotRegistered' } });
  await call('POST', `/matches/${match}/messages`, me.token, { body: 'orada mısın' });
  await arrived();
  expect(await devices()).toEqual([]);
});

test('selfie kararı ve yeniden açılan hesap bildirilir, kapalı hesaba bildirim gitmez', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  const match = await matched(me, ada);
  await settings(me.token, { on: [], showText: false });
  const face = await sharp({ create: { width: 60, height: 80, channels: 3, background: '#345' } }).png().toBuffer();
  await upload('/me/selfie', face, { pose: 'ear' }, me.token);
  await admin(`selfie/${me.id}`, { accept: true });
  expect(await arrived()).toMatchObject([{ to: phone(me), body: 'Profilin onaylandı', data: { to: 'selfie' } }]);

  const wait = patient();
  await settings(me.token, ALL);
  await call('POST', `/matches/${match}/messages`, ada.token, { body: 'selam' });
  await call('POST', '/reports', ada.token, { userId: me.id, reason: 'spam' });
  const report = (await admin('isler')).body.reports[0];
  await admin(`sikayet/${report.id}`, { close: true });
  expect(await arrived(wait)).toEqual([]);
  await call('POST', '/me/appeal', me.token, { body: 'yanlış' });
  await admin(`itiraz/${(await admin('isler')).body.appeals[0].id}`, { accept: true });
  expect((await arrived()).map((m) => m.title)).toEqual(['Hesabın yeniden açık']);
});

test('bildirim servisi çökse de istekler çalışır', async () => {
  const [me, ada] = [await owner('Ben'), await owner('Ada')];
  answer = () => { throw new Error('servis yok'); };
  await swipe(me.token, ada.id);
  expect((await swipe(ada.token, me.id)).body.match).toBeTruthy();
  await rest();
  expect(await login('5321112233')).toBeTruthy();
});
