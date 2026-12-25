import { PAIR_TABLE } from '@wimble/shared';
import { describe, expect, test } from 'vitest';
import { pool } from '../src/db.ts';
import { call, live, person, useApp } from './helpers.ts';

useApp();
type Person = Awaited<ReturnType<typeof person>>;
async function couple(): Promise<[Person, Person, string]> {
  const [a, b] = [await person('Ada'), await person('Bora', { gender: 'man' })];
  await call('POST', '/swipes', a.token, { userId: b.id, kind: 'like' });
  return [a, b, (await call('POST', '/swipes', b.token, { userId: a.id, kind: 'like' })).body.match.id];
}
const minutesLeft = (iso: string) => (new Date(iso).getTime() - Date.now()) / 60_000;

describe('iki kişilik masa', () => {
  test('ikisi oturunca 10 dakika başlar, ikisi de isterse uzar, kimse görmez', async () => {
    const [a, b, match] = await couple();
    const phone = await live(b.token);
    const { id } = (await call('POST', `/matches/${match}/table`, a.token)).body;
    expect(await phone.waitFor('pair')).toMatchObject({ roomId: id, from: 'Ada' });
    expect((await call('GET', '/matches', b.token)).body[0].table).toEqual({ roomId: id, waiting: true });
    expect((await call('POST', `/matches/${match}/table`, b.token)).body.id).toBe(id);

    const c = await person('Can');
    expect((await call('GET', '/rooms', c.token)).body).toEqual([]);
    expect((await call('POST', `/rooms/${id}/join`, c.token)).status).toBe(404);
    expect((await call('POST', `/rooms/${id}/continue`, a.token)).status).toBe(409);

    await call('POST', `/rooms/${id}/join`, b.token);
    let room = (await call('GET', `/rooms/${id}`, a.token)).body;
    expect(room).toMatchObject({ pair: true, talk: { started: true, wants: false, extended: false } });
    expect(minutesLeft(room.closesAt)).toBeCloseTo(PAIR_TABLE.minutes, 0);

    await call('POST', `/rooms/${id}/continue`, a.token);
    await call('POST', `/rooms/${id}/continue`, a.token);
    // Tek taraflı istek karşıya söylenmez.
    expect((await call('GET', `/rooms/${id}`, b.token)).body.talk).toEqual({ started: true, wants: false, extended: false });
    await call('POST', `/rooms/${id}/continue`, b.token);
    room = (await call('GET', `/rooms/${id}`, b.token)).body;
    expect(room.talk.extended).toBe(true);
    expect(minutesLeft(room.closesAt)).toBeCloseTo(PAIR_TABLE.extendedMinutes, 0);
  });

  test('biri kalkınca masa kapanır, kendi odası olan da masa kurabilir', async () => {
    const [a, b, match] = await couple();
    const own = (await call('POST', '/rooms', a.token, { title: 'Masa', topic: 'sohbet', district: 'moda', entry: 'open', capacity: 4 })).body.id;
    const { id } = (await call('POST', `/matches/${match}/table`, a.token)).body;
    await call('POST', `/rooms/${id}/join`, b.token);
    // Masadan kalkmadan başka odaya geçmek de görüşmeyi bitirir.
    await call('POST', `/rooms/${own}/join`, b.token);
    expect((await call('GET', `/rooms/${id}`, a.token)).status).toBe(403);
    expect((await call('GET', '/matches', a.token)).body[0].table).toBeNull();
    const again = (await call('POST', `/matches/${match}/table`, b.token)).body.id;
    expect(again).not.toBe(id);
    await call('DELETE', `/matches/${match}`, a.token);
    expect((await call('GET', `/rooms/${again}`, b.token)).status).toBe(403);
    const { n } = (await pool.query('select count(*) as n from rooms where match_id is not null and closed_at is null')).rows[0];
    expect(n).toBe(0);
  });
});

describe('kime açık', () => {
  const room = { title: 'Masa', topic: 'sohbet', district: 'moda', entry: 'open' };
  test('yalnızca kadınlara açık oda başkasına görünmez', async () => {
    const [a, b, c] = [await person('Ada'), await person('Bora', { gender: 'man' }), await person('Ceren')];
    expect((await call('POST', '/rooms', b.token, { ...room, capacity: 4, crowd: 'women' })).status).toBe(403);
    const { id } = (await call('POST', '/rooms', a.token, { ...room, capacity: 4, crowd: 'women' })).body;
    expect((await call('GET', '/rooms', b.token)).body).toEqual([]);
    expect((await call('POST', `/rooms/${id}/join`, b.token)).status).toBe(403);
    expect((await call('GET', '/rooms', c.token)).body).toMatchObject([{ id, crowd: 'women' }]);
    expect((await call('POST', `/rooms/${id}/join`, c.token)).body.status).toBe('in');
  });

  test('dengeli odada bir taraf sandalyelerin yarısını geçemez', async () => {
    const owner = await person('Ada');
    const { id } = (await call('POST', '/rooms', owner.token, { ...room, capacity: 4, crowd: 'balanced' })).body;
    const join = async (name: string, gender: string) => (await call('POST', `/rooms/${id}/join`, (await person(name, { gender })).token)).status;
    expect(await join('Ceren', 'woman')).toBe(200);
    expect(await join('Defne', 'woman')).toBe(409);
    expect(await join('Bora', 'man')).toBe(200);
    expect(await join('Deniz', 'nonbinary')).toBe(200);
  });
});
