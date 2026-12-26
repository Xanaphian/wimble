import { describe, expect, test } from 'vitest';
import { ANYWHERE } from '@wimble/shared';
import { call, live, person, profile, useApp } from './helpers.ts';

useApp();
const names = (list: { name: string }[]) => list.map((p) => p.name).sort();
const swipe = (token: string, userId: string, kind = 'like') => call('POST', '/swipes', token, { userId, kind });

describe('keşfet', () => {
  test('tercih, yaş ve mesafe iki yönlü uygulanır', async () => {
    const wants = (interestedIn: string[], over = {}) => ({ filters: { minAge: 18, maxAge: 99, maxKm: 30, interestedIn, ...over } });
    const me = await person('Ben', { gender: 'woman', ...wants(['man'], { maxAge: 35, maxKm: 10 }) });
    await person('Uygun', { gender: 'man', ...wants(['woman']) });
    await person('Erkek arayan', { gender: 'man', ...wants(['man']) });
    await person('Kadın', { gender: 'woman' });
    await person('Büyük', { gender: 'man', birthdate: '1980-01-01' });
    await person('Uzak', { gender: 'man', district: 'sariyer' });
    await person('Beni yaşlı bulan', { gender: 'man', ...wants(['woman'], { maxAge: 20 }) });
    expect(names((await call('GET', '/discover', me.token)).body)).toEqual(['Uygun']);
  });

  test('sınırsız uzaklıkta başka şehirdekiler de çıkar', async () => {
    const reach = (maxKm: number) => ({ filters: { minAge: 18, maxAge: 99, maxKm, interestedIn: ['woman'] } });
    const me = await person('Ben', reach(200));
    await person('Bursalı', { district: 'bursa' });
    await person('Vanlı', { district: 'van' });
    expect(names((await call('GET', '/discover', me.token)).body)).toEqual(['Bursalı']);
    expect((await call('PUT', '/me', me.token, profile({ name: 'Ben', ...reach(ANYWHERE) }))).status).toBe(200);
    expect(names((await call('GET', '/discover', me.token)).body)).toEqual(['Bursalı', 'Vanlı']);
    expect((await call('PUT', '/me', me.token, profile({ name: 'Ben', ...reach(ANYWHERE + 1) }))).status).toBe(400);
  });

  test('kaydırılan kişi bir daha çıkmaz, geri alınca döner', async () => {
    const [me, a] = [await person('Ben'), await person('Ada')];
    await swipe(me.token, a.id, 'pass');
    expect((await call('GET', '/discover', me.token)).body).toEqual([]);
    expect((await call('POST', '/swipes/undo', me.token)).body.person.name).toBe('Ada');
    expect(names((await call('GET', '/discover', me.token)).body)).toEqual(['Ada']);
    expect((await call('POST', '/swipes/undo', me.token)).status).toBe(409);
  });

  test('süper beğeni günde üç tanedir ve kimden geldiği keşfette söylenmez', async () => {
    const me = await person('Ben');
    const others = [await person('Ada'), await person('Bora'), await person('Can'), await person('Defne')];
    for (const o of others.slice(0, 3)) expect((await swipe(me.token, o.id, 'super')).status).toBe(200);
    expect((await swipe(me.token, others[3]!.id, 'super')).status).toBe(429);
    const list = (await call('GET', '/discover', others[0]!.token)).body;
    expect(names(list)).toContain('Ben');
    expect(list.every((p: { superLikedYou: boolean }) => !p.superLikedYou)).toBe(true);
  });
});

describe('eşleşme ve mesaj', () => {
  test('aynı anda gelen karşılıklı beğeni her zaman tek eşleşme kurar', async () => {
    for (let i = 0; i < 8; i++) {
      const [a, b] = [await person('Ada'), await person('Bora')];
      const [x, y] = await Promise.all([swipe(a.token, b.id), swipe(b.token, a.id)]);
      expect([x.body.match, y.body.match].filter(Boolean)).toHaveLength(1);
      expect((await call('GET', '/matches', a.token)).body).toHaveLength(1);
    }
  });

  test('mesaj, okundu bilgisi ve yabancıya kapalılık', async () => {
    const [a, b, c] = [await person('Ada'), await person('Bora'), await person('Can')];
    const phone = await live(b.token);
    await swipe(a.token, b.id);
    expect(phone.events.some((e) => e.type === 'match')).toBe(false);
    const { match } = (await swipe(b.token, a.id)).body;
    expect((await phone.waitFor('match')).match.person.name).toBe('Ada');

    const sent = (await call('POST', `/matches/${match.id}/messages`, a.token, { body: ' Selam ' })).body;
    expect(sent.body).toBe('Selam');
    expect((await phone.waitFor('message')).message.id).toBe(sent.id);
    expect((await call('GET', '/matches', b.token)).body[0]).toMatchObject({ person: { district: expect.any(String) }, unread: 1, lastMessage: { body: 'Selam' } });

    const writer = await live(a.token);
    await call('POST', `/matches/${match.id}/read`, b.token);
    expect((await writer.waitFor('read')).upTo).toBe(sent.id);
    expect((await call('GET', '/matches', b.token)).body[0].unread).toBe(0);

    for (const [method, url] of [['GET', 'messages'], ['POST', 'messages'], ['POST', 'read']] as const) {
      expect((await call(method, `/matches/${match.id}/${url}`, c.token, method === 'POST' ? { body: 'x' } : undefined)).status).toBe(404);
    }
    expect((await call('DELETE', `/matches/${match.id}`, c.token)).status).toBe(404);
    expect((await call('GET', `/people/${a.id}`, c.token)).status).toBe(404);
  });

  test('şikâyet eşleşmeyi kaldırır ve iki tarafı birbirine kapatır', async () => {
    const [a, b] = [await person('Ada'), await person('Bora')];
    await swipe(a.token, b.id);
    await swipe(b.token, a.id);
    expect((await call('POST', '/reports', a.token, { userId: b.id, reason: 'harassment' })).status).toBe(200);
    expect((await call('GET', '/matches', b.token)).body).toEqual([]);
    expect((await call('GET', `/people/${a.id}`, b.token)).status).toBe(404);
    expect((await swipe(b.token, a.id)).status).toBe(404);
  });
});
