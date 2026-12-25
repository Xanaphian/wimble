import { AccessToken, TokenVerifier } from 'livekit-server-sdk';
import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { pool } from '../src/db.ts';
import { call, live, person, raw, useApp } from './helpers.ts';

useApp();
type Person = Awaited<ReturnType<typeof person>>;
const openRoom = async (owner: Person, over: object = {}) =>
  (await call('POST', '/rooms', owner.token, { title: 'Gece sohbeti', topic: 'gece', district: 'moda', entry: 'open', capacity: 4, ...over })).body.id as string;
const join = (id: string, p: Person) => call('POST', `/rooms/${id}/join`, p.token);
const seats = async (id: string, p: Person) =>
  (await call('GET', `/rooms/${id}`, p.token)).body.seats.map((s: { name: string }) => s.name);

describe('oda', () => {
  test('açılır, listelenir, kişi başı tek oda olur', async () => {
    const [a, b] = [await person('Ada'), await person('Bora')];
    const id = await openRoom(a);
    expect((await call('GET', '/rooms', b.token)).body).toMatchObject([{ id, title: 'Gece sohbeti', capacity: 4, seats: [{ name: 'Ada', isOwner: true }] }]);
    expect((await call('POST', '/rooms', a.token, { title: 'İkinci', topic: 'oyun', district: 'moda', entry: 'open', capacity: 4 })).status).toBe(409);
    expect((await call('GET', `/rooms/${id}`, b.token)).status).toBe(403);
  });

  test('aynı anda gelenler kapasiteyi aşamaz, sahibin sandalyesi saklı kalır', async () => {
    const owner = await person('Sahip');
    const id = await openRoom(owner, { capacity: 3 });
    await call('POST', `/rooms/${id}/leave`, owner.token);
    const guests = await Promise.all(['A', 'B', 'C', 'D', 'E'].map((n) => person(n + n)));
    const results = await Promise.all(guests.map((g) => join(id, g)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(2);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect((await join(id, owner)).body.status).toBe('in');
    expect(await seats(id, owner)).toHaveLength(3);
  });

  test('başka odaya geçen ilkinden kalkar', async () => {
    const [a, b, c] = [await person('Ada'), await person('Bora'), await person('Can')];
    const [first, second] = [await openRoom(a), await openRoom(b)];
    await join(first, c);
    await join(second, c);
    expect(await seats(first, a)).toEqual(['Ada']);
    expect(await seats(second, b)).toEqual(['Bora', 'Can']);
  });

  test('onaylı odaya sahibin kabulüyle girilir', async () => {
    const [a, b, c] = [await person('Ada'), await person('Bora'), await person('Can')];
    const id = await openRoom(a, { entry: 'approval' });
    const phone = await live(b.token);
    expect((await join(id, b)).body.status).toBe('pending');
    await join(id, c);
    expect((await call('GET', `/rooms/${id}`, b.token)).status).toBe(403);
    expect((await call('GET', `/rooms/${id}`, a.token)).body.requests.map((r: { name: string }) => r.name)).toEqual(['Bora', 'Can']);
    expect((await call('POST', `/rooms/${id}/requests/${b.id}`, b.token, { accept: true })).status).toBe(403);
    await call('POST', `/rooms/${id}/requests/${b.id}`, a.token, { accept: true });
    expect((await phone.waitFor('room_accepted')).roomId).toBe(id);
    expect((await join(id, b)).body.status).toBe('in');
    await call('POST', `/rooms/${id}/requests/${c.id}`, a.token, { accept: false });
    expect((await join(id, c)).status).toBe(403);
  });

  test('sahip susturur, çıkarır ve kapatır; başkası yapamaz', async () => {
    const [a, b, c] = [await person('Ada'), await person('Bora'), await person('Can')];
    const id = await openRoom(a);
    await join(id, b);
    await join(id, c);
    const voiceOf = async (p: Person) => {
      const { token } = (await call('POST', `/rooms/${id}/voice`, p.token)).body;
      return (await new TokenVerifier('devkey', 'secret').verify(token)).video!;
    };
    expect(await voiceOf(b)).toMatchObject({ room: id, roomJoin: true, canPublish: true, canPublishSources: ['camera', 'microphone'] });
    expect((await call('POST', `/rooms/${id}/members/${c.id}/mute`, b.token, { muted: true })).status).toBe(403);
    await call('POST', `/rooms/${id}/members/${b.id}/mute`, a.token, { muted: true });
    expect((await voiceOf(b)).canPublish).toBe(false);

    const phone = await live(c.token);
    expect((await call('DELETE', `/rooms/${id}/members/${c.id}`, b.token)).status).toBe(403);
    await call('DELETE', `/rooms/${id}/members/${c.id}`, a.token);
    expect((await phone.waitFor('room_left')).reason).toBe('removed');
    expect((await join(id, c)).status).toBe(403);
    expect((await call('POST', `/rooms/${id}/voice`, c.token)).status).toBe(403);
    expect((await call('GET', '/rooms', c.token)).body).toEqual([]);

    expect((await call('DELETE', `/rooms/${id}`, b.token)).status).toBe(403);
    expect((await call('DELETE', `/rooms/${id}`, a.token)).status).toBe(200);
    expect((await call('GET', `/rooms/${id}`, b.token)).status).toBe(403);
    expect((await call('GET', '/rooms', a.token)).body).toEqual([]);
  });

  test('sonradan gelen önceki mesajları görmez, dışarıdan yazılamaz', async () => {
    const [a, b] = [await person('Ada'), await person('Bora')];
    const id = await openRoom(a);
    await call('POST', `/rooms/${id}/messages`, a.token, { body: 'eski' });
    expect((await call('POST', `/rooms/${id}/messages`, b.token, { body: 'x' })).status).toBe(403);
    const phone = await live(b.token);
    await join(id, b);
    await call('POST', `/rooms/${id}/messages`, a.token, { body: 'yeni' });
    await phone.waitFor('room_message');
    const bodies = (await call('GET', `/rooms/${id}`, b.token)).body.messages.map((m: { body: string }) => m.body);
    expect(bodies).toContain('yeni');
    expect(bodies).not.toContain('eski');
  });

  test('odadan beğeni gizlidir, karşılıklıysa eşleşme olur', async () => {
    const [a, b, c] = [await person('Ada'), await person('Bora'), await person('Can')];
    const id = await openRoom(a);
    await join(id, b);
    const phone = await live(b.token);
    expect((await call('POST', `/rooms/${id}/members/${b.id}/like`, a.token)).body.match).toBeNull();
    expect((await call('GET', `/rooms/${id}`, a.token)).body.likedIds).toEqual([b.id]);
    expect((await call('GET', `/rooms/${id}`, b.token)).body.likedIds).toEqual([]);
    expect(phone.events.map((e) => e.type)).toEqual(['ready']);
    expect((await call('POST', `/rooms/${id}/members/${c.id}/like`, a.token)).status).toBe(404);
    expect((await call('POST', `/rooms/${id}/members/${a.id}/like`, c.token)).status).toBe(403);
    const { match } = (await call('POST', `/rooms/${id}/members/${a.id}/like`, b.token)).body;
    expect(match).toMatchObject({ source: 'room', roomTitle: 'Gece sohbeti', person: { name: 'Ada' } });
  });

  test('engelleyenler aynı masada kalamaz ve yeniden oturamaz', async () => {
    const [a, b, c] = [await person('Ada'), await person('Bora'), await person('Can')];
    const id = await openRoom(a);
    await join(id, b);
    await join(id, c);
    await call('POST', '/blocks', b.token, { userId: c.id });
    expect(await seats(id, a)).toEqual(['Ada', 'Can']);
    expect((await join(id, b)).status).toBe(403);
    expect((await call('GET', '/rooms', b.token)).body).toEqual([]);
    await call('POST', '/blocks', a.token, { userId: c.id });
    expect(await seats(id, a)).toEqual(['Ada']);
  });

  test('süresi dolan odaya girilemez', async () => {
    const [a, b] = [await person('Ada'), await person('Bora')];
    const id = await openRoom(a);
    await pool.query(`update rooms set closes_at = now() - interval '1 second' where id = $1`, [id]);
    expect((await join(id, b)).status).toBe(404);
    expect((await call('GET', '/rooms', b.token)).body).toEqual([]);
  });
});

test('ses sunucusu bildirimi yalnızca geçerli imzayla kabul edilir', async () => {
  const body = JSON.stringify({ event: 'room_started', room: { name: 'x' } });
  const post = (authorization: string) => raw('/livekit/webhook', body, { authorization, 'content-type': 'application/webhook+json' });
  expect(await post('sahte')).toBe(401);
  const token = new AccessToken('devkey', 'secret');
  token.sha256 = createHash('sha256').update(body).digest('base64');
  expect(await post(await token.toJwt())).toBe(200);
});
