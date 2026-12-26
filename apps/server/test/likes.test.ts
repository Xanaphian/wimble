import { REVEAL, type Likes } from '@wimble/shared';
import { expect, test } from 'vitest';
import { pool } from '../src/db.ts';
import { call, live, person, useApp } from './helpers.ts';

useApp({ testPurchases: true });
const like = (token: string, userId: string, kind = 'like') => call('POST', '/swipes', token, { userId, kind });
const likes = async (token: string): Promise<Likes> => (await call('GET', '/likes', token)).body;
const reveal = (token: string, id: string) => call('POST', `/likes/${id}/reveal`, token);
/** Saati ileri almak yerine hakkın başladığı anı geri alır. */
const wait = (userId: string, hours: number) => pool.query('update users set reveal_from = reveal_from - make_interval(hours => $2) where id = $1', [userId, hours]);

/** Bugünün kaydırmaları dün yapılmış sayılır. */
const yesterday = () => pool.query(`update swipes set created_at = created_at - interval '1 day'`);

test('kilitli beğeni kim olduğunu hiçbir yerden sızdırmaz', async () => {
  const [me, a, b] = [await person('Ben'), await person('Ada'), await person('Bora')];
  const phone = await live(me.token);
  await like(a.token, me.id);
  await like(b.token, me.id, 'super');
  expect(await phone.waitFor('liked')).toEqual({ type: 'liked' });
  const list = await likes(me.token);
  expect(list.items.map((i) => [i.kind, i.open])).toEqual([['super', false], ['like', false]]);
  const raw = JSON.stringify(list);
  for (const secret of ['Ada', 'Bora', a.id, b.id, '/photos/']) expect(raw).not.toContain(secret);
  // Bulanıklığın gizli sayısı da gitmez.
  expect(Object.keys(list.items[0]!).sort()).toEqual(['at', 'id', 'kind', 'open', 'preview']);
  expect(list.items[0]).toMatchObject({ preview: expect.stringMatching(/^data:image\/jpeg;base64,/) });
  expect((await call('GET', `/people/${b.id}`, me.token)).status).toBe(404);
});

test('hak 6 saatte bir gelir, en fazla iki birikir, süper beğeni de aynı haktan düşer', async () => {
  const me = await person('Ben');
  for (const name of ['Ada', 'Bora', 'Can', 'Defne']) await like((await person(name)).token, me.id, name === 'Can' ? 'super' : 'like');
  const ids = (await likes(me.token)).items.map((i) => i.id);
  expect((await likes(me.token)).reveals.left).toBe(1);
  const first = await reveal(me.token, ids[0]!);
  expect(first.body).toMatchObject({ item: { kind: 'super', person: { name: 'Can', superLikedYou: true } }, reveals: { left: 0 } });
  expect((await reveal(me.token, ids[1]!)).status).toBe(403);
  // Açılan açık kalır ve yeniden hak yemez.
  expect((await reveal(me.token, ids[0]!)).status).toBe(200);
  expect((await call('GET', `/people/${first.body.item.person.id}`, me.token)).status).toBe(200);

  const left = new Date((await likes(me.token)).reveals.nextAt!).getTime() - Date.now();
  expect(left).toBeGreaterThan(0);
  expect(left).toBeLessThanOrEqual(REVEAL.everyHours * 3_600_000);

  await wait(me.id, 100);
  expect((await likes(me.token)).reveals).toEqual({ left: 2, nextAt: null });
  // Aynı anda gelen iki istek iki ayrı hak harcar, fazlasını değil.
  const both = await Promise.all(ids.slice(1).map((id) => reveal(me.token, id)));
  expect(both.map((r) => r.status).sort()).toEqual([200, 200, 403]);
  expect((await likes(me.token)).reveals.left).toBe(0);
});

test('ücretli paket herkesi gösterir, süresi dolunca kendiliğinden biter', async () => {
  const [me, a] = [await person('Ben'), await person('Ada')];
  await like(a.token, me.id);
  const bought = await call('POST', '/me/plus', me.token, { pack: 'week' });
  expect(new Date(bought.body.plusUntil).getTime() - Date.now()).toBeCloseTo(7 * 86_400_000, -5);
  expect(await likes(me.token)).toMatchObject({ plus: true, items: [{ open: true, person: { name: 'Ada' } }] });
  await pool.query(`update users set plus_until = now() - interval '1 minute' where id = $1`, [me.id]);
  expect(await likes(me.token)).toMatchObject({ plus: false, items: [{ open: false }] });
  expect((await call('GET', '/me', me.token)).body.plusUntil).toBeNull();
});

test('yanıtlanan, engellenen ve odadan gizlice beğenen listede yer almaz', async () => {
  const me = await person('Ben');
  const [a, b, c, d] = [await person('Ada'), await person('Bora'), await person('Can'), await person('Defne')];
  for (const p of [a, b, c]) await like(p.token, me.id);
  await like(me.token, a.id, 'pass');
  await yesterday();
  await like(me.token, b.id);
  await call('POST', '/blocks', c.token, { userId: me.id });
  const { id: room } = (await call('POST', '/rooms', me.token, { title: 'Masa', topic: 'sohbet', district: 'moda', entry: 'open', capacity: 4 })).body;
  await call('POST', `/rooms/${room}/join`, d.token);
  await call('POST', `/rooms/${room}/members/${me.id}/like`, d.token);
  expect((await likes(me.token)).items).toEqual([]);
  expect((await call('GET', '/me', me.token)).body.shownThisWeek).toBe(3);
});

test('geçilen kişinin kilitli kartı o gün listede kalır, kim olduğu sayıdan anlaşılmaz', async () => {
  const [me, ada, bora] = [await person('Ben'), await person('Ada'), await person('Bora')];
  await like(ada.token, me.id);
  const before = await likes(me.token);
  for (const other of [bora, ada]) {
    await like(me.token, other.id, 'pass');
    expect(await likes(me.token)).toEqual(before);
  }
  await yesterday();
  expect((await likes(me.token)).items).toEqual([]);
});

test('geçtiğin kişiyi sonradan açarsan kart açık kalır, açtıktan sonra geçersen kalkar', async () => {
  const [me, ada, bora] = [await person('Ben'), await person('Ada'), await person('Bora')];
  await like(ada.token, me.id);
  await like(me.token, ada.id, 'pass');
  await reveal(me.token, (await likes(me.token)).items[0]!.id);
  expect((await likes(me.token)).items).toMatchObject([{ open: true, person: { name: 'Ada' } }]);
  await like(me.token, ada.id, 'pass');
  expect((await likes(me.token)).items).toEqual([]);
  // Plus zaten herkesi görür; geçtiği kart hemen kalkar.
  await like(bora.token, me.id);
  await call('POST', '/me/plus', me.token, { pack: 'week' });
  await like(me.token, bora.id, 'pass');
  expect((await likes(me.token)).items).toEqual([]);
});

test('biten eşleşme kilitli kart olarak geri gelmez', async () => {
  const [me, ada] = [await person('Ben'), await person('Ada')];
  await like(ada.token, me.id);
  const { match } = (await like(me.token, ada.id)).body;
  await call('DELETE', `/matches/${match.id}`, me.token);
  expect((await likes(me.token)).items).toEqual([]);
});
