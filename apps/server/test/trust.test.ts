import { riskOf } from '@wimble/shared';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { pool } from '../src/db.ts';
import { admin, call, live, login, nextPhone, person, upload, uploadPhoto, useApp, web } from './helpers.ts';

const stops: string[] = [];
useApp({ sendCode: async (_phone, _code, stopUrl) => void stops.push(stopUrl) });
type Person = Awaited<ReturnType<typeof person>>;
async function couple(): Promise<[Person, Person, string]> {
  const [a, b] = [await person('Ada'), await person('Bora')];
  await call('POST', '/swipes', a.token, { userId: b.id, kind: 'like' });
  const { match } = (await call('POST', '/swipes', b.token, { userId: a.id, kind: 'like' })).body;
  return [a, b, match.id];
}
const say = (p: Person, match: string, body: string) => call('POST', `/matches/${match}/messages`, p.token, { body });

describe('kanıt', () => {
  test('eşleşmeyi kaldırıp kaçan kişi 30 gün daha şikâyet edilebilir ve yazdıkları durur', async () => {
    const [a, b, match] = await couple();
    await say(b, match, 'Çirkin söz');
    await call('DELETE', `/matches/${match}`, b.token);
    expect((await call('GET', '/matches', a.token)).body).toEqual([]);
    expect((await say(b, match, 'bir daha')).status).toBe(404);
    const ended = (await call('GET', '/matches/ended', a.token)).body;
    expect(ended).toMatchObject([{ person: { id: b.id, name: 'Bora' }, reported: false }]);
    await call('POST', '/reports', a.token, { userId: b.id, reason: 'harassment' });
    const { reports } = (await admin('isler')).body;
    expect(reports).toMatchObject([{ name: 'Bora', reporter: 'Ada', evidence: [{ who: 'reported', body: 'Çirkin söz' }] }]);
    expect((await call('GET', '/matches/ended', a.token)).body[0].reported).toBe(true);
  });

  test('şikâyet anındaki yazışma, hesap silinse de kalır; başkasının odası sızmaz', async () => {
    const [a, b, match] = await couple();
    await say(b, match, 'Kanıt');
    const stranger = await person('Can');
    const { id: room } = (await call('POST', '/rooms', b.token, { title: 'Masa', topic: 'sohbet', district: 'moda', entry: 'open', capacity: 4 })).body;
    await call('POST', `/rooms/${room}/messages`, b.token, { body: 'Oda sözü' });
    await call('POST', '/reports', a.token, { userId: b.id, reason: 'spam', roomId: room });
    await call('POST', '/reports', stranger.token, { userId: b.id, reason: 'spam', roomId: room });
    await call('DELETE', '/me', b.token);
    expect((await admin('isler')).body.reports.map((r: any) => r.evidence.map((e: any) => e.body))).toEqual([['Kanıt'], []]);
  });
});

test('kapatılan hesap nedenini görür, itiraz eder, geri açılır', async () => {
  const [a, b, match] = await couple();
  const phone = await live(b.token);
  await call('POST', '/reports', a.token, { userId: b.id, reason: 'spam' });
  expect((await admin('isler', undefined, 'yanlış'.normalize('NFD').replace(/[^a-z]/g, ''))).status).toBe(401);
  const report = (await admin('isler')).body.reports[0];
  await admin(`sikayet/${report.id}`, { close: true, rule: 'spam' });
  await phone.waitFor('me');
  expect((await call('GET', '/me', b.token)).body.closed).toMatchObject({ rule: 'spam', appeal: 'none' });
  for (const [method, url] of [['GET', '/discover'], ['GET', '/likes'], ['PUT', '/me']] as const) expect((await call(method, url, b.token, method === 'PUT' ? {} : undefined)).status).toBe(403);
  const other = await person('Can');
  expect((await call('GET', '/discover', other.token)).body.map((p: any) => p.name)).toEqual(['Ada']);
  expect((await say(a, match, 'x')).status).toBe(404);

  expect((await call('POST', '/me/appeal', b.token, { body: 'Yanlışlık var' })).status).toBe(200);
  expect((await call('POST', '/me/appeal', b.token, {})).status).toBe(409);
  expect((await call('GET', '/me', b.token)).body.closed.appeal).toBe('waiting');
  const [appeal] = (await admin('isler')).body.appeals;
  expect(appeal).toMatchObject({ body: 'Yanlışlık var', reason: 'spam' });
  await admin(`itiraz/${appeal.id}`, { accept: false });
  expect((await call('GET', '/me', b.token)).body.closed.appeal).toBe('rejected');
  await pool.query('update appeals set decided_at = null');
  await admin(`itiraz/${appeal.id}`, { accept: true });
  expect((await call('GET', '/me', b.token)).body.closed).toBeNull();
  expect((await call('GET', '/discover', b.token)).status).toBe(200);
});

test('numaraya günde üç kod gider ve sahibi SMS bağlantısından kapatabilir', async () => {
  const phone = nextPhone();
  const ask = async () => {
    await pool.query(`update login_codes set sent_at = now() - interval '1 minute'`);
    return call('POST', '/auth/code', undefined, { phone });
  };
  expect([(await ask()).status, (await ask()).status, (await ask()).status]).toEqual([200, 200, 200]);
  expect((await ask()).body.error).toContain('günde en fazla 3');
  await pool.query(`update login_codes set window_started_at = now() - interval '25 hours'`);
  const path = new URL(stops.at(-1)!).pathname;
  // Bağlantıyı yalnızca açmak numarayı kapatmaz.
  expect((await web('GET', path)).text).toContain('Numaramı kapat');
  expect((await ask()).status).toBe(200);
  expect((await web('POST', path)).status).toBe(303);
  expect((await ask()).status).toBe(403);
  // Kapatma düğmesine ikinci kez basmak numarayı yeniden açmaz.
  await web('POST', path);
  expect((await ask()).status).toBe(403);
  expect((await web('GET', path)).text).toContain('?ac=1');
  await web('POST', `${path}?ac=1`);
  expect((await ask()).status).toBe(200);
  expect((await web('GET', '/kapat/uydurma')).status).toBe(404);
});

test('nazik veda tek mesajla iki tarafı da kapatır, karşı taraf vedayı okur', async () => {
  const [a, b, match] = await couple();
  const phone = await live(b.token);
  expect((await call('POST', `/matches/${match}/farewell`, a.token, { id: 'thanks' })).status).toBe(200);
  expect((await phone.waitFor('message')).message.body).toContain('güzeldi');
  expect((await call('GET', '/matches', a.token)).body).toEqual([]);
  expect((await call('GET', '/matches', b.token)).body).toMatchObject([{ farewell: true, unread: 1 }]);
  expect((await call('GET', `/matches/${match}/messages`, b.token)).body).toHaveLength(1);
  expect((await say(b, match, 'ama neden')).status).toBe(409);
  expect((await say(a, match, 'x')).status).toBe(404);
  expect((await call('POST', `/matches/${match}/table`, b.token)).status).toBe(409);
});

describe('selfie ve fotoğraf başvurusu', () => {
  const picture = (seed: number) => {
    const pixels = Buffer.from(Array.from({ length: 30 * 40 * 3 }, (_, i) => (Math.sin(Math.floor(i / 3) * 0.13 * seed) + 1) * 127));
    return sharp(pixels, { raw: { width: 30, height: 40, channels: 3 } }).resize(600, 800).png().toBuffer();
  };
  test('selfie bir insanın onayıyla işaret verir, yeni fotoğraf işareti kaldırır', async () => {
    const a = await person('Ada');
    expect((await upload('/me/selfie', await picture(1), { pose: 'uydurma' }, a.token)).status).toBe(400);
    expect((await upload('/me/selfie', await picture(1), { pose: 'peace' }, a.token)).body).toMatchObject({ selfie: 'waiting', verified: false });
    const [selfie] = (await admin('isler')).body.selfies;
    expect(selfie).toMatchObject({ id: a.id, pose: 'peace' });
    expect((await call('GET', `/photos/${selfie.file}`)).status).toBe(404);
    await admin(`selfie/${a.id}`, { accept: true });
    expect((await call('GET', '/me', a.token)).body).toMatchObject({ verified: true, selfie: 'none' });
    expect((await uploadPhoto(a.token)).body.verified).toBe(false);
  });

  test('üye olmayan biri çalınan fotoğrafını bildirir, aynı görseli kullanan profil bulunur', async () => {
    const [thief, other] = [await login(nextPhone()), await login(nextPhone())];
    await uploadPhoto(thief, await picture(3));
    await uploadPhoto(other, await picture(7));
    const copy = await sharp(await picture(3)).resize(300, 400).jpeg({ quality: 60 }).toBuffer();
    expect((await upload('/photo-claims', copy, { contact: 'yanlis' })).status).toBe(400);
    expect((await upload('/photo-claims', copy, { contact: 'biri@example.com', detail: 'Bu benim' })).status).toBe(200);
    const [claim] = (await admin('isler')).body.claims;
    expect(claim.people).toHaveLength(1);
    await admin(`fotograf/${claim.id}`, { closeIds: [claim.people[0].id] });
    expect((await call('GET', '/me', thief)).body.closed.rule).toBe('fake');
    expect((await call('GET', '/me', other)).body.closed).toBeNull();
  });
});

test('para, IBAN, numara ve bağlantı içeren mesaj tanınır, sıradan söz tanınmaz', () => {
  const cases: [string, ReturnType<typeof riskOf>][] = [
    ['TR33 0006 1005 1978 6457 8413 26', 'iban'], ['kart no 4543 6012 3456 7890', 'iban'],
    ['Bana 500 tl gönderir misin', 'money'], ['Acil para lazım', 'money'], ['Papara var mı', 'money'], ['Kripto işine girelim', 'money'],
    ['WhatsApp’tan yazsana', 'app'], ['telegrama geçelim', 'app'], ['0532 123 45 67 ara beni', 'app'], ['instam ada.x', 'app'],
    ['şuna bak bit.ly/abc', 'link'], ['https://site.com', 'link'],
    ['Selam, nasılsın?', null], ['Hafta sonu Kadıköy’de kahve içelim mi', null], ['Param yok bu ay, evdeyim', null], ['Parktaki ağaçların altında oturduk', null],
    ['Saat 19.30 uygun mu', null], ['Sinyal çekmiyor burada', null], ['Teftiş vardı işte', null], ['2500 kişilik konserdeydik', null], ['Tamam.o zaman görüşürüz', null],
  ];
  expect(cases.map(([text]) => [text, riskOf(text)])).toEqual(cases);
});
