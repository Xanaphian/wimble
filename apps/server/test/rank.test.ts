import { DEFAULTS, featuresOf, fit, PERSONAL_FREEDOM, pairUp, rankDeck, rankRooms, type Mind, type Rival, type RoomView, type Seeker, type Sitter } from '@wimble/rank';
import { expect, test } from 'vitest';

const mind = (over: Partial<Mind> = {}): Mind => ({ id: 'ben', age: 28, intent: 'open', interests: ['Kahve', 'Konser'], verified: false, full: 0.7, appeal: 0, weights: null, ...over });
const rival = (id: string, over: Partial<Rival> = {}): Rival => ({
  ...mind({ id }), km: 5, district: id, online: false, idleDays: 0, ageDays: 100, seen: 100, doubt: 0, waiting: 0, weekly: 30, reply: 0.6, care: 1,
  likedYou: null, known: false, met: false, room: null, pick: false, again: false, ...over,
});
const at = (over = {}) => ({ day: '2026-12-25', swiped: 0, size: 20, ...over });
const order = (me: Mind, people: Rival[], over = {}) => rankDeck(me, people, at(over)).map((r) => r.id);

test('tek taraflı ilgi değil, karşılıklı ihtimal öne geçer', () => {
  // İkisi de sana göre aynı; biri senin gibilerden hoşlanıyor, diğeri hoşlanmıyor.
  const swipes = (liked: boolean) => Array.from({ length: 60 }, (_, i) => ({ x: featuresOf(mind({ id: 'x' }), mind({ interests: i % 2 ? ['Konser'] : ['Futbol'] }), { km: 5, met: false }), liked: i % 2 ? liked : !liked, weight: 1 }));
  const into = fit(swipes(true), DEFAULTS, PERSONAL_FREEDOM);
  const notInto = fit(swipes(false), DEFAULTS, PERSONAL_FREEDOM);
  expect(order(mind(), [rival('istemez', { weights: notInto }), rival('ister', { weights: into })])[0]).toBe('ister');
});

test('beğenilerden öğrenir ama veri yokken ortalamada kalır', () => {
  expect(fit([], DEFAULTS, PERSONAL_FREEDOM)).toEqual(DEFAULTS);
  const samples = Array.from({ length: 80 }, (_, i) => ({ x: featuresOf(mind(), mind({ interests: i % 2 ? ['Kamp'] : ['Dizi'] }), { km: 5, met: false }), liked: i % 2 === 1, weight: 1 }));
  const me = mind({ weights: fit(samples, DEFAULTS, PERSONAL_FREEDOM) });
  const deck = rankDeck(me, [rival('dizici', { interests: ['Dizi'] }), rival('kampçı', { interests: ['Kamp'] })], at());
  expect(deck[0]).toEqual({ id: 'kampçı', why: [{ kind: 'intent', intent: 'open' }, { kind: 'taste', interest: 'Kamp' }] });
});

test('uzun süredir girmeyen, yanıt vermeyen ve beğeniye boğulan geride kalır', () => {
  const plain = Array.from({ length: 5 }, (_, i) => rival(`p${i}`));
  for (const over of [{ idleDays: 30 }, { reply: 0.15 }, { waiting: 300 }, { care: 0.3 }]) expect(order(mind(), [rival('geride', over), ...plain]).at(-1)).toBe('geride');
});

test('gizli beğeni sırada az da olsa öne çıkar ama yeri belli olmaz ve gerekçede görünmez', () => {
  const crowd = (liked: boolean) => Array.from({ length: 120 }, (_, i) => rival(`k${i}`, { likedYou: liked && i % 6 === 0 ? 'like' : null }));
  const likers = (ids: string[]) => ids.filter((id) => Number(id.slice(1)) % 6 === 0).length;
  const places = new Set<number>();
  let [boosted, plain] = [0, 0];
  for (let v = 0; v < 60; v++) {
    const me = mind({ id: `v${v}` });
    const deck = order(me, crowd(true));
    boosted += likers(deck);
    plain += likers(order(me, crowd(false)));
    places.add(deck.findIndex((id) => Number(id.slice(1)) % 6 === 0));
    expect(likers(deck.slice(0, 4))).toBeLessThan(4);
  }
  expect(boosted).toBeGreaterThan(plain * 1.3);
  // Her dört karttan en fazla biri yer değiştirir; destenin çoğu yine beğenmeyenlerdir.
  expect(boosted / (60 * 20)).toBeLessThan(0.45);
  expect(places.size).toBeGreaterThan(3);
  const why = (liked: boolean) => rankDeck(mind(), [rival('a', { likedYou: liked ? 'super' : null, care: liked ? 0.5 : 1, reply: liked ? 0.9 : 0.4 })], at())[0]!.why;
  expect(why(true)).toEqual(why(false));
});

test('listeyi yenilemek sırayı değiştirmez, gizli beğeniyi ele vermez', () => {
  const people = Array.from({ length: 80 }, (_, i) => rival(`k${i}`, { likedYou: i % 5 === 0 ? 'like' : null }));
  expect(order(mind(), people)).toEqual(order(mind(), [...people].reverse()));
  // Her karttan sonra yenileyen de aynı kişileri aynı sırayla görür.
  let left = people;
  const oneByOne: string[] = [];
  for (let n = 0; n < 12; n++) {
    const next = order(mind(), left, { swiped: n })[0]!;
    oneByOne.push(next);
    left = left.filter((p) => p.id !== next);
  }
  const likers = (ids: string[]) => ids.filter((id) => Number(id.slice(1)) % 5 === 0).length;
  expect(Math.abs(likers(oneByOne) - likers(order(mind(), people).slice(0, 12)))).toBeLessThanOrEqual(1);
});

test('günün eşleşmeleri kararlıdır: birbirini kendi çiftinden çok isteyen iki kişi kalmaz', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `k${String(i).padStart(2, '0')}`);
  const all = ids.flatMap((a, i) => ids.slice(i + 1).map((b, j) => ({ a, b, score: Math.sin(i * 7.3 + j * 3.1) })));
  const pairs = pairUp(all);
  const best = new Map(pairs.flatMap((p) => [[p.a, p.score], [p.b, p.score]] as [string, number][]));
  expect(best.size).toBe(30);
  expect(all.filter((p) => p.score > best.get(p.a)! && p.score > best.get(p.b)!)).toEqual([]);
});

test('odalar konuya, masadakilere ve boş yere göre sıralanır', () => {
  const seeker: Seeker = { ...mind({ interests: ['Plak', 'Konser'] }), gender: 'woman', interestedIn: ['man'], minAge: 18, maxAge: 99 };
  const guest = (id: string, over: Partial<Sitter> = {}): Sitter => ({ ...seeker, id, gender: 'man', interestedIn: ['woman'], km: 3, met: false, ...over });
  const room = (id: string, over: Partial<RoomView> = {}): RoomView => ({ id, ownerId: `${id}-1`, topic: 'oyun', capacity: 6, km: 3, minutesLeft: 600, minutesOld: 60, people: [guest(`${id}-1`), guest(`${id}-2`)], ...over });
  const ranked = (...rooms: RoomView[]) => rankRooms(seeker, rooms, { visits: {}, hour: 15 }).map((r) => r.id);
  expect(ranked(room('oyun'), room('plak', { topic: 'muzik' }))[0]).toBe('plak');
  expect(ranked(room('dolu', { capacity: 2 }), room('yer var'))[0]).toBe('yer var');
  expect(ranked(room('boş', { people: [] }), room('canlı'))[0]).toBe('canlı');
  expect(ranked(room('uymaz', { people: [guest('a', { interestedIn: ['man'] }), guest('b', { interestedIn: ['man'] })] }), room('uyar'))[0]).toBe('uyar');
  expect(ranked(room('yakın', { km: 0 }), room('benim', { ownerId: 'ben', people: [], km: 90 }))[0]).toBe('benim');
  expect(rankRooms(seeker, [room('oyun'), room('muzik', { topic: 'muzik' })], { visits: { oyun: 12 }, hour: 15 })[0]!.id).toBe('oyun');
});
