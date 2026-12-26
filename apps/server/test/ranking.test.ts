import type { Candidate, Widen } from '@wimble/shared';
import { expect, test } from 'vitest';
import { pool } from '../src/db.ts';
import { makeDailyPairs, refreshModel, refreshStats } from '../src/ranking.ts';
import { admin, call, person, useApp } from './helpers.ts';

useApp();
type Who = { token: string; id: string; name: string };
const swipe = (from: Who, to: Who, kind = 'like') => call('POST', '/swipes', from.token, { userId: to.id, kind });
const deck = async (who: Who): Promise<Candidate[]> => (await call('GET', '/discover', who.token)).body;
const names = async (who: Who) => (await deck(who)).map((p) => p.name);
const wants = (interestedIn: string[], over = {}) => ({ filters: { minAge: 18, maxAge: 99, maxKm: 30, interestedIn, ...over } });
const back = (days: number) => pool.query('update swipes set created_at = created_at - make_interval(days => $1)', [days]);

test('seni geçen kişi karşına çıkmaz; geçtiğin kişi ancak bir ay sonra, en sonda döner', async () => {
  const [me, a, b] = [await person('Ben'), await person('Ada'), await person('Bora')];
  await swipe(a, me, 'pass');
  expect(await names(me)).toEqual(['Bora']);
  expect(await names(a)).not.toContain('Ben');
  await back(31);
  await swipe(me, a, 'pass');
  await back(31);
  const list = await deck(me);
  expect(list.map((p) => p.name)).toEqual(['Bora', 'Ada']);
  expect(list[1]!.why![0]).toEqual({ kind: 'again' });
  await swipe(me, b);
  await back(400);
  expect(await names(me)).toEqual(['Ada']);
});

test('ayrılan iki kişi, kayıt silindikten sonra da yeniden çıkmaz', async () => {
  const [a, b] = [await person('Ada'), await person('Bora')];
  await swipe(a, b);
  const { match } = (await swipe(b, a)).body;
  await call('DELETE', `/matches/${match.id}`, a.token);
  await pool.query('delete from matches');
  await pool.query('delete from swipes');
  expect(await names(a)).toEqual([]);
  expect(await names(b)).toEqual([]);
});

test('kaydırmalardan zevkini öğrenir, geri alınanı unutur', { timeout: 15_000 }, async () => {
  const me = await person('Ben', { interests: ['Kahve'] });
  for (let i = 0; i < 12; i++) await swipe(me, await person(`K${i}x`, { interests: [i % 2 ? 'Kamp' : 'Dizi'] }), i % 2 ? 'like' : 'pass');
  await person('Kampçı', { interests: ['Kamp'] });
  await person('Dizici', { interests: ['Dizi'] });
  const list = await deck(me);
  // Az tanınan iki kişinin sırasında rastlantı payı var; sıranın kendisi rank.test.ts'te sınanır.
  expect(list.map((p) => p.name).sort()).toEqual(['Dizici', 'Kampçı']);
  expect(list.find((p) => p.name === 'Kampçı')!.why).toContainEqual({ kind: 'taste', interest: 'Kamp' });
  const known = async () => (await pool.query('select swipes from tastes where user_id = $1', [me.id])).rows[0].swipes;
  expect(await known()).toBe(12);
  await pool.query(`delete from swipes where from_id = $1 and kind = 'like'`, [me.id]);
  await pool.query('update tastes set swipes = 0');
  await deck(me);
  expect(await known()).toBe(0);
});

test('aynı masada oturanlar birbirine öne çıkar ve gerekçesi yazar', async () => {
  const [me, a] = [await person('Ben'), await person('Ada')];
  for (const n of ['Bora', 'Can', 'Defne']) await person(n);
  const { id } = (await call('POST', '/rooms', me.token, { title: 'Plak gecesi', topic: 'muzik', district: 'moda', entry: 'open', capacity: 4 })).body;
  await call('POST', `/rooms/${id}/join`, a.token);
  for (const [who, other] of [[me, a], [a, me]] as const) {
    const found = (await deck(who)).find((p) => p.name === other.name)!;
    expect(found.why).toContainEqual({ kind: 'met', room: 'Plak gecesi' });
  }
});

test('günün eşleşmesi iki tarafta da en üsttedir ve gizli beğeniyi ele vermez', async () => {
  const fan = { interests: ['Plak', 'Konser', 'Tavla'], intent: 'serious' };
  const [a, b] = [await person('Ada', { gender: 'woman', ...fan, ...wants(['man']) }), await person('Bora', { gender: 'man', ...fan, ...wants(['woman']) })];
  const liker = await person('Cem', { gender: 'man', ...fan, ...wants(['woman']) });
  await swipe(liker, a, 'super');
  expect(await makeDailyPairs()).toBe(1);
  expect(await makeDailyPairs()).toBe(0);
  for (const [who, other] of [[a, 'Bora'], [b, 'Ada']] as const) {
    const [first, ...rest] = await deck(who);
    expect(first).toMatchObject({ name: other });
    expect(first!.why![0]).toEqual({ kind: 'pick' });
    expect(rest.every((p) => p.why!.every((w) => w.kind !== 'pick'))).toBe(true);
  }
  await swipe(a, b, 'pass');
  expect(await names(b)).not.toContain('Ada');
});

test('liste bitince en az değişiklikle kaç kişinin çıkacağını söyler', async () => {
  const me = await person('Ben', wants(['woman'], { maxKm: 5 }));
  const widen = async (): Promise<Widen | null> => (await call('GET', '/discover/widen', me.token)).body.widen;
  expect(await widen()).toBeNull();
  await person('Yaşlı', { birthdate: '1950-01-01' });
  await person('Sarıyerli', { district: 'sariyer' });
  await person('Bursalı', { district: 'bursa' });
  // Beş kişiye ulaşana kadar açılır; burada en uzaktaki de gerekir.
  expect(await widen()).toMatchObject({ what: 'km', people: 2, filters: { maxKm: 100, interestedIn: ['woman'] } });
});

test('özetler: seçici birinin beğenisi daha çok sayılır, tek şikâyet görünürlüğü etkilemez', async () => {
  const [a, b] = [await person('Ada'), await person('Bora')];
  const [picky, eager] = [await person('Seçici'), await person('Herkesçi')];
  for (let i = 0; i < 12; i++) {
    const other = await person(`K${i}x`);
    await swipe(picky, other, 'pass');
    await swipe(eager, other);
  }
  await refreshStats();
  await swipe(picky, a);
  await swipe(eager, b);
  await refreshStats(new Date(Date.now() - 1000));
  const stat = async (id: string) => (await pool.query('select * from user_stats where user_id = $1', [id])).rows[0];
  expect((await stat(a.id)).appeal).toBeGreaterThan((await stat(b.id)).appeal);
  expect(await stat(a.id)).toMatchObject({ seen: 1, waiting: 1, care: 1 });

  await call('POST', '/reports', picky.token, { userId: b.id, reason: 'spam' });
  await refreshStats();
  expect((await stat(b.id)).care).toBe(1);
  await call('POST', '/reports', eager.token, { userId: b.id, reason: 'spam' });
  await refreshStats();
  expect((await stat(b.id)).care).toBeCloseTo(0.6);
  expect((await admin('isler')).body.suspects.find((s: { id: string }) => s.id === b.id).signs).toContain('reported');
  await admin(`supheli/${b.id}`, { close: false });
  expect((await admin('isler')).body.suspects.some((s: { id: string }) => s.id === b.id)).toBe(false);
});

test('eşleşme bitince geri çekilen beğeni, öğrenirken ve özetlerde yine beğeni sayılır', async () => {
  const [a, b] = [await person('Ada'), await person('Bora')];
  await swipe(a, b);
  const { match } = (await swipe(b, a)).body;
  const read = async () => {
    await refreshStats();
    return (await pool.query('select appeal, like_rate from user_stats order by user_id')).rows;
  };
  const before = await read();
  await call('DELETE', `/matches/${match.id}`, a.token);
  await pool.query(`update swipes set kind = 'pass' where from_id = $1`, [a.id]);
  // Özet, bir önceki özetteki beğeni oranını kullanır; ilk durumdan yeniden hesaplanır.
  await pool.query('truncate user_stats');
  expect(await read()).toEqual(before);
});

test('ortak model yeterli veri olmadan değişmez, daha iyi tahmin edince değişir', async () => {
  expect(await refreshModel()).toBe('waiting');
  const people: Who[] = [];
  for (let i = 0; i < 16; i++) people.push(await person(`K${i}x`, { intent: i % 2 ? 'serious' : 'casual' }));
  // Burada herkes yalnızca kendisiyle aynı şeyi arayanı beğenir. Sınama payı kimliğin ilk hanelerine bağlı olduğundan sabitlenir.
  for (const [i, a] of people.entries()) for (const [j, b] of people.entries()) {
    if (i !== j) await pool.query(`insert into swipes (from_id, to_id, kind, source) values ($1, $2, $3, 'swipe')`, [a.id, b.id, i % 2 === j % 2 ? 'like' : 'pass']);
  }
  const tested = people.filter((p) => parseInt(p.id.slice(0, 2), 16) % 5 === 0).length;
  expect(await refreshModel(100)).toBe(tested && tested < people.length ? 'replaced' : 'kept');
  await pool.query('delete from rank_model');
});
