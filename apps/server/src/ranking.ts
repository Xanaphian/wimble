import { completeness, DEFAULTS, featuresOf, fit, GLOBAL_FREEDOM, logLoss, pairScore, pairUp, PERSONAL_FREEDOM, rankDeck, SIZE, type Mind, type Ranked, type Rival, type Sample, type Traits } from '@wimble/rank';
import { ageFrom, ANYWHERE, DECK, DISTANCES, INTERESTS, LIMITS, type Filters, type Gender, type Intent, type Widen } from '@wimble/shared';
import { one, pool, rows, SHOWS_FACE, transaction } from './db.ts';
import { hub } from './hub.ts';

// Algoritmanın veritabanı tarafı: adayları bulur, özetleri ve öğrenilen ağırlıkları güncel tutar.
// Hesabın kendisi packages/rank içindedir.

/** Sıralamaya giren sütunlar. `u` kişi, `t` özeti, `w` eğilimi. */
const TRAITS = `u.id, u.birthdate, u.intent, u.interests, u.verified_at is not null as verified, u.district,
  u.bio <> '' as has_bio, jsonb_array_length(u.prompts) as prompt_count, (select count(*) from photos p where p.user_id = u.id and p.shown) as photo_count,
  coalesce(t.appeal, 0) as appeal, w.weights`;
export const TRAIT_JOINS = 'left join user_stats t on t.user_id = u.id left join tastes w on w.user_id = u.id';
type TraitRow = {
  id: string; birthdate: string; intent: Intent; interests: string[]; verified: boolean; district: string;
  has_bio: boolean; prompt_count: number; photo_count: number; appeal: number; weights: number[] | null;
};
const toMind = (r: TraitRow): Mind => ({
  id: r.id, age: ageFrom(r.birthdate), intent: r.intent, interests: r.interests, verified: r.verified, appeal: r.appeal,
  full: completeness({ photos: r.photo_count, bio: r.has_bio, prompts: r.prompt_count }),
  // Özellik listesi değişirse eski ağırlıklar sessizce yanlış yere düşmesin.
  weights: r.weights?.length === SIZE ? r.weights : null,
});

/** Verilen kişilerin sıralamada kullanılan hâli. */
export async function loadMinds(ids: string[]): Promise<Map<string, Mind>> {
  const list = await rows<TraitRow>(pool, `select ${TRAITS} from users u ${TRAIT_JOINS} where u.id = any($1)`, [ids]);
  return new Map(list.map((r) => [r.id, toMind(r)]));
}

type Model = { common: number[] | null; rare: number[] | null };
export async function loadModel(): Promise<Model> {
  const row = await one<{ weights: number[] | null; rare: number[] | null }>(pool, 'select weights, rare from rank_model');
  return { common: row?.weights?.length === SIZE ? row.weights : null, rare: row?.rare?.length === INTERESTS.length ? row.rare : null };
}

// Aday bulma -------------------------------------------------------------------

/** Son doğum günü sınırları: "18 ile 30 arası", 31. yaş gününe bir gün kalanı da kapsar. */
const AGED = (person: string, min: string, max: string) =>
  `${person}.birthdate <= current_date - make_interval(years => ${min}) and ${person}.birthdate > current_date - make_interval(years => ${max} + 1)`;

type Seeker = { id: string; gender: Gender; interested_in: Gender[]; birthdate: string | null; min_age: number; max_age: number; max_km: number; lat: number; lng: number };
const seekerOf = async (userId: string) =>
  (await one<Seeker>(pool, 'select id, gender, interested_in, birthdate, min_age, max_age, max_km, lat, lng from users where id = $1', [userId]))!;
/**
 * Arayan kişi, tablodan değil sabit değerlerden. Böylece veritabanı aradığı yaşı ve cinsiyeti baştan bilir,
 * herkesi gezmek yerine uygun dizini seçer. `$1`-`$9` onundur, sorgunun kendi değerleri `$10`dan başlar.
 */
const ME = `(select $1::uuid as id, $2::text as gender, $3::text[] as interested_in, $4::date as birthdate,
  $5::int as min_age, $6::int as max_age, $7::int as max_km, $8::float8 as lat, $9::float8 as lng) me`;
const asMe = (me: Seeker) => [me.id, me.gender, me.interested_in, me.birthdate, me.min_age, me.max_age, me.max_km, me.lat, me.lng];

/**
 * Karşına çıkmayacak kişiler. Bir kez toplanır ve adaylar bu listeye göre elenir; her aday için
 * beş ayrı tabloya bakmak kalabalıkta yavaş kalır. Sorgunun başına `with` ile eklenir.
 */
const GONE = `gone as materialized (
  select blocked_id as id from blocks where blocker_id = $1 union all select blocker_id from blocks where blocked_id = $1
  -- Geçilen kişi uzun süre sonra bir kez daha çıkabilir, beğenilen çıkmaz.
  union all select to_id from swipes where from_id = $1 and (kind <> 'pass' or created_at > now() - make_interval(days => ${DECK.retryDays}))
  -- Seni yeni geçmiş birine beğeni göndermek boşa gider.
  union all select from_id from swipes where to_id = $1 and kind = 'pass' and created_at > now() - make_interval(days => ${DECK.retryDays})
  union all select b from matches where a = $1 and ended_at is null union all select a from matches where b = $1 and ended_at is null
  union all select b from parted where a = $1 union all select a from parted where b = $1)`;

/**
 * İki tarafın filtreleri, engeller ve daha önceki kaydırmalar. Uzaklık ve benim yaş aralığım ayrı durur;
 * "aralığı biraz açsan" önerisi onları değiştirerek sayar.
 */
const OPEN_TO_ME = `u.onboarded and ${SHOWS_FACE('u.id')} and u.id <> me.id and u.closed_at is null
  and u.gender = any(me.interested_in) and me.gender = any(u.interested_in)
  and ${AGED('me', 'u.min_age', 'u.max_age')}
  and u.id not in (select id from gone)`;
/**
 * Bu kişi Keşfet'te karşıma çıkabilir miydi? Onun tercihlerine, engellere, ayrılığa ve fotoğrafına bakar. Kendi süzgecim
 * sayılmaz, onu istediğim an değiştirebilirim. Beni geçmiş olması da sayılmaz: yanıt bunu ele verirdi.
 */
export const couldMeet = async (viewerId: string, userId: string): Promise<boolean> => !!(await one(
  pool,
  `select 1 from users me join users u on u.id = $2 where me.id = $1 and u.onboarded and has_photo(u.id) and not is_blocked(me.id, u.id)
     and me.gender = any(u.interested_in) and ${AGED('me', 'u.min_age', 'u.max_age')}
     and not exists (select 1 from parted x where x.a = least(me.id, u.id) and x.b = greatest(me.id, u.id))`, [viewerId, userId]));

const MY_AGES = AGED('u', 'me.min_age', 'me.max_age');
const MY_REACH = `(me.max_km >= ${ANYWHERE} or km_between(me.lat, me.lng, u.lat, u.lng) <= me.max_km)`;

/** Tek seferde tartılan kişi sayısı. Fazlası sıralamayı iyileştirmez, yalnızca yavaşlatır. */
const POOL = 400;

type RivalRow = TraitRow & {
  km: number; idle: number; age_days: number; seen: number; doubt: number; waiting: number; weekly: number; reply: number; care: number;
  liked: 'like' | 'super' | null; known: boolean; met: boolean; room: string | null; pick: boolean; again: boolean;
};
async function rivalsOf(me: Seeker, limit = POOL, activeDays: number | null = null): Promise<Rival[]> {
  const fits = `${OPEN_TO_ME} and ${MY_AGES} and ${MY_REACH}`;
  const list = await rows<RivalRow>(
    pool,
    // Üç kaynak: seninle bağı olanlar, en son etkin olan yeni kişiler, çok önce geçtiklerin. Ayrı ayrı arandığı için
    // kalabalık bir şehirde herkesi gezmek gerekmez.
    `with ${GONE}, bound as (
       select u.id from ${ME} join users u on u.id in (
         select from_id from swipes where to_id = $1 and kind <> 'pass'
         union select case when a = $1 then b else a end from daily_pairs where day = wimble_day() and $1 in (a, b)
         union select case when a = $1 then b else a end from tablemates where $1 in (a, b))
       where ${fits} order by u.last_active_at desc limit $10),
     fresh as (
       select u.id from ${ME} join users u on true
       where ${fits} and ($11::int is null or u.last_active_at > now() - make_interval(days => $11))
         and u.id not in (select to_id from swipes where from_id = $1)
       order by u.last_active_at desc limit $10),
     passed as (
       select u.id from ${ME} join users u on u.id in (select to_id from swipes where from_id = $1 and kind = 'pass')
       where ${fits} order by u.last_active_at desc limit 40),
     near as (
       select u.id, km_between(me.lat, me.lng, u.lat, u.lng) as km, l.kind as liked, l.source as liked_from,
         d.day is not null as pick, tm.a is not null as met, tm.room_id, u.id in (select id from passed) as again
       from (select id from bound union select id from fresh union select id from passed) c
       join users u on u.id = c.id cross join ${ME}
       left join swipes l on l.from_id = u.id and l.to_id = me.id and l.kind <> 'pass'
       left join daily_pairs d on d.day = wimble_day() and d.a = least(me.id, u.id) and d.b = greatest(me.id, u.id)
       left join tablemates tm on tm.a = least(me.id, u.id) and tm.b = greatest(me.id, u.id))
     select ${TRAITS}, n.km, n.liked, -- Odadan gelen beğeni ücretli pakette de gizlidir.
       coalesce(n.liked_from = 'swipe', false) and sees_liker($1, u.id) as known, n.met, n.pick, n.again,
       (select title from rooms r where r.id = n.room_id) as room,
       extract(epoch from now() - u.last_active_at)::float8 / 86400 as idle, extract(epoch from now() - u.created_at)::float8 / 86400 as age_days,
       coalesce(t.seen, 0) as seen, coalesce(t.doubt, 0.58) as doubt, coalesce(t.waiting, 0) as waiting, coalesce(t.weekly, 0) as weekly,
       coalesce(t.reply, 0.6) as reply, coalesce(t.care, 1) as care
     from near n join users u on u.id = n.id ${TRAIT_JOINS}`,
    [...asMe(me), limit, activeDays]);
  return list.map((r) => ({
    ...toMind(r), km: r.km, district: r.district, online: hub.isOnline(r.id), idleDays: r.idle, ageDays: r.age_days, seen: r.seen, doubt: r.doubt,
    waiting: r.waiting, weekly: r.weekly, reply: r.reply, care: r.care, likedYou: r.liked, known: r.known, met: r.met, room: r.room, pick: r.pick, again: r.again,
  }));
}

/** Önce son bir haftada görünenlere bakılır; kalabalık şehirde bu yeter ve çok daha hızlıdır. Azsa herkes tartılır. */
async function rivalsFor(userId: string): Promise<Rival[]> {
  const me = await seekerOf(userId);
  const recent = await rivalsOf(me, POOL, 7);
  return recent.length >= POOL / 2 ? recent : rivalsOf(me);
}

/** Keşfet'in sıradaki kartları. */
export async function deckOf(userId: string): Promise<Ranked[]> {
  await refreshTaste(userId);
  const [people, minds, model, now] = await Promise.all([
    rivalsFor(userId), loadMinds([userId]), loadModel(),
    one<{ day: string; swiped: number }>(pool, `select wimble_day() as day, (select count(*) from swipes where from_id = $1) as swiped`, [userId]),
  ]);
  return rankDeck(minds.get(userId)!, people, { day: now!.day, swiped: now!.swiped, size: DECK.size, ...model });
}

/** Kimse kalmadıysa hangi filtre en az oynatılarak yeni kişiler çıkar. */
export async function widenFor(userId: string): Promise<Widen | null> {
  const me = await seekerOf(userId);
  const filters: Filters = { minAge: me.min_age, maxAge: me.max_age, maxKm: me.max_km, interestedIn: me.interested_in };
  const farther = await rows<{ stop: number; n: number }>(
    pool,
    `with ${GONE}, places as (
       select u.lat, u.lng, count(*) as n from ${ME} join users u on true where ${OPEN_TO_ME} and ${MY_AGES} group by u.lat, u.lng)
     select stop, sum(n)::int as n from ${ME} cross join places u
       cross join lateral (select min(d) as stop from unnest($10::int[]) d where d >= km_between(me.lat, me.lng, u.lat, u.lng)) s
     where stop > me.max_km group by stop order by stop`,
    [...asMe(me), DISTANCES]);
  // En yakın durakta birkaç kişi varsa orada durulur; yoksa birkaç kişiye ulaşana kadar açılır.
  let people = 0;
  for (const { stop, n } of farther) {
    people += n;
    if (people >= 5 || stop === farther.at(-1)!.stop) return { filters: { ...filters, maxKm: stop }, what: 'km', people };
  }
  const minAge = Math.max(LIMITS.minAge, me.min_age - 3);
  const maxAge = Math.min(LIMITS.maxAge, me.max_age + 3);
  const aged = await one<{ n: number }>(
    pool, `with ${GONE} select count(*) as n from ${ME} join users u on true where ${OPEN_TO_ME} and ${AGED('u', '$10::int', '$11::int')} and not (${MY_AGES}) and ${MY_REACH}`, [...asMe(me), minAge, maxAge]);
  return aged!.n ? { filters: { ...filters, minAge, maxAge }, what: 'age', people: aged!.n } : null;
}

// Öğrenme ---------------------------------------------------------------------

type SwipeRow = { from_id: string; to_id: string; liked: boolean; weight: number; km: number; met: boolean };
/**
 * Beğenmiş miydi? Eşleşme bitirilince beğeni geri çekilip 'pass' olabilir. Karşısına çıktığında
 * beğendiği yine doğrudur, o yüzden öğrenirken beğeni sayılır.
 */
const LIKED = `(s.kind <> 'pass' or exists (select 1 from matches had where had.a = least(s.from_id, s.to_id) and had.b = greatest(s.from_id, s.to_id)))`;
/**
 * Bir kaydırmanın ne kadar şey söylediği: süper beğeni ve sohbete dönen beğeni iki kat sayılır, eskiler yavaşça unutulur.
 */
const SWIPES = `select s.from_id, s.to_id, ${LIKED} as liked, km_between(a.lat, a.lng, b.lat, b.lng) as km,
    exists (select 1 from tablemates tm where tm.a = least(s.from_id, s.to_id) and tm.b = greatest(s.from_id, s.to_id)) as met,
    0.5 ^ (extract(epoch from now() - s.created_at)::float8 / 86400 / 60) * case when s.kind = 'super' or exists (
      select 1 from matches m where m.a = least(s.from_id, s.to_id) and m.b = greatest(s.from_id, s.to_id)
        and exists (select 1 from messages x where x.match_id = m.id and x.sender_id = m.a) and exists (select 1 from messages x where x.match_id = m.id and x.sender_id = m.b)
    ) then 2 else 1 end as weight
  from swipes s join users a on a.id = s.from_id join users b on b.id = s.to_id and b.birthdate is not null`;

async function samplesOf(list: SwipeRow[], rare: number[] | null): Promise<Sample[]> {
  const minds = await loadMinds([...new Set(list.flatMap((s) => [s.from_id, s.to_id]))]);
  return list.flatMap((s) => {
    const [from, to] = [minds.get(s.from_id), minds.get(s.to_id)];
    return from && to ? [{ x: featuresOf(from as Traits, to, { km: s.km, met: s.met, rare }), liked: s.liked, weight: s.weight }] : [];
  });
}

const LEARN = { /** Bundan az kaydırmada kişisel eğilim çıkarılmaz. */ from: 10, /** Bu kadar yeni kaydırmada bir tazelenir. */ every: 5, last: 300 };

/** Kişinin eğilimini son kaydırmalarından yeniden çıkarır. Her seferinde baştan hesaplandığı için geri alınan kaydırma iz bırakmaz. */
export async function refreshTaste(userId: string): Promise<void> {
  const state = (await one<{ n: number; known: number | null }>(
    pool, `select (select count(*) from swipes where from_id = $1) as n, (select swipes from tastes where user_id = $1) as known`, [userId]))!;
  if (state.n < LEARN.from || (state.known !== null && Math.abs(state.n - state.known) < LEARN.every)) return;
  const model = await loadModel();
  const samples = await samplesOf(
    await rows<SwipeRow>(pool, `${SWIPES} where s.from_id = $1 order by s.created_at desc limit $2`, [userId, LEARN.last]), model.rare);
  const weights = fit(samples, model.common ?? DEFAULTS, PERSONAL_FREEDOM);
  await pool.query(
    `insert into tastes (user_id, weights, swipes) values ($1, $2, $3)
     on conflict (user_id) do update set weights = excluded.weights, swipes = excluded.swipes, fitted_at = now()`, [userId, weights, state.n]);
}

const TEACH = { /** Ortak model bundan az kaydırmayla değiştirilmez. */ from: 2000, last: 6000, perPerson: 40 };

/**
 * Ortak ağırlıkları herkesin kaydırmalarından yeniden hesaplar. Yeni model, görmediği kaydırmaları
 * eskisinden daha iyi tahmin edemiyorsa kullanılmaz.
 */
export async function refreshModel(minimum = TEACH.from): Promise<'kept' | 'replaced' | 'waiting'> {
  const counts = await rows<{ interest: string; n: number }>(pool, 'select interest, count(*) as n from users, unnest(interests) interest where onboarded group by interest');
  const people = (await one<{ n: number }>(pool, 'select count(*) as n from users where onboarded'))!.n;
  // Herkesin yazdığı ilgi alanı 0,5, çok ender olan 2 sayılır. Az kişi varken hepsi 1'e yakın durur.
  const rare = INTERESTS.map((i) => {
    const share = ((counts.find((c) => c.interest === i)?.n ?? 0) + 20 * 0.18) / (people + 20);
    return Math.max(0.5, Math.min(2, Math.log(1 / share) / Math.log(1 / 0.18)));
  });
  await pool.query('insert into rank_model (rare) values ($1) on conflict (one) do update set rare = excluded.rare', [rare]);

  const list = await rows<SwipeRow>(
    pool,
    `select * from (${SWIPES} join (
       select from_id as f, to_id as t, row_number() over (partition by from_id order by created_at desc) as nth from swipes where created_at > now() - interval '90 days'
     ) k on k.f = s.from_id and k.t = s.to_id and k.nth <= $1 order by s.created_at desc limit $2) x`, [TEACH.perPerson, TEACH.last]);
  if (list.length < minimum) return 'waiting';
  const samples = await samplesOf(list, rare);
  // Kişiler bölünür, kaydırmalar değil: model hiç tanımadığı insanlarda sınanır.
  const tested = (i: number) => parseInt(list[i]!.from_id.slice(0, 2), 16) % 5 === 0;
  const [learn, test] = [samples.filter((_, i) => !tested(i)), samples.filter((_, i) => tested(i))];
  const current = (await loadModel()).common ?? DEFAULTS;
  const next = fit(learn, DEFAULTS, GLOBAL_FREEDOM);
  const loss = logLoss(test, next);
  if (!test.length || loss >= logLoss(test, current)) return 'kept';
  await pool.query('update rank_model set weights = $1, loss = $2, fitted_at = now()', [next, loss]);
  return 'replaced';
}

/**
 * Kişi özetlerini tazeler. `since` verilirse yalnızca o andan beri kaydıran, kaydırılan, yazışan ya da şikâyet edilenler.
 */
export async function refreshStats(since: Date | null = null): Promise<void> {
  await pool.query(
    `with touched as (
       select id from users where $1::timestamptz is null and onboarded
       union select from_id from swipes where created_at > $1 union select to_id from swipes where created_at > $1
       union select m.a from messages x join matches m on m.id = x.match_id where x.created_at > $1
       union select m.b from messages x join matches m on m.id = x.match_id where x.created_at > $1
       union select reported_id from reports where (created_at > $1 or resolved_at > $1) and reported_id is not null)
     insert into user_stats (user_id, seen, appeal, doubt, like_rate, weekly, waiting, reply, care, updated_at)
     select k.id, r.seen, greatest(-1.5, least(1.5, ln((r.liked + 3) / (r.expected + 3)))), sqrt(1.0 / (r.liked + 3)),
       (g.likes + 3.5) / (g.n + 10), g.weekly, r.waiting, (c.answered + 3.0) / (c.got + 5.0), power(0.6, greatest(0, p.reporters - 1)), now()
     from touched k
     -- Gelen kaydırmalar. Herkesi beğenen birinin beğenisi az, seçici birininki çok şey söyler.
     cross join lateral (
       select count(*) as seen, count(*) filter (where ${LIKED})::float8 as liked, coalesce(sum(coalesce(t.like_rate, 0.35)), 0)::float8 as expected,
         count(*) filter (where s.kind <> 'pass' and s.created_at > now() - interval '14 days'
           and not exists (select 1 from swipes back where back.from_id = s.to_id and back.to_id = s.from_id)) as waiting
       from swipes s left join user_stats t on t.user_id = s.from_id
       where s.to_id = k.id and s.source = 'swipe' and s.created_at > now() - interval '60 days') r
     cross join lateral (
       select count(*) as n, count(*) filter (where ${LIKED}) as likes, count(*) filter (where created_at > now() - interval '7 days') as weekly
       from swipes s where s.from_id = k.id and s.source = 'swipe' and s.created_at > now() - interval '60 days') g
     cross join lateral (
       select count(*) as got, count(*) filter (where exists (select 1 from messages x where x.match_id = m.id and x.sender_id = k.id)) as answered
       from matches m where (m.a = k.id or m.b = k.id) and m.created_at > now() - interval '60 days'
         and exists (select 1 from messages x where x.match_id = m.id and x.sender_id <> k.id and x.created_at < now() - interval '1 day')) c
     -- Tek kişinin şikâyeti görünürlüğü etkilemez.
     cross join lateral (
       select count(distinct reporter_id) as reporters from reports where reported_id = k.id and resolved_at is null) p
     on conflict (user_id) do update set seen = excluded.seen, appeal = excluded.appeal, doubt = excluded.doubt, like_rate = excluded.like_rate,
       weekly = excluded.weekly, waiting = excluded.waiting, reply = excluded.reply, care = excluded.care, updated_at = now()`, [since]);
}

// Günün eşleşmesi --------------------------------------------------------------

/** Çift, ancak ikisi de birbirinin en iyi adayları arasındaysa kurulur; yoksa o gün kimse öne çıkarılmaz. */
const BEST = { share: 0.3, most: 15 };
/** Aynı anda bakılan kişi. Bağlantıların çoğu uygulamayı kullananlara kalsın. */
const AT_ONCE = 3;

export async function makeDailyPairs(): Promise<number> {
  const today = await one<{ day: string; done: boolean }>(pool, 'select wimble_day() as day, exists (select 1 from daily_pairs where day = wimble_day()) as done');
  if (today!.done) return 0;
  const model = await loadModel();
  const active = await rows<{ id: string; idle: number; reply: number; care: number }>(
    pool,
    `select u.id, extract(epoch from now() - u.last_active_at)::float8 / 86400 as idle, coalesce(t.reply, 0.6) as reply, coalesce(t.care, 1) as care
     from users u left join user_stats t on t.user_id = u.id where u.onboarded and u.closed_at is null and u.last_active_at > now() - interval '3 days'`);
  const awake = new Set(active.map((a) => a.id));
  const minds = await loadMinds([...awake]);
  // Son bir ayda denenmiş çift yeniden kurulmaz.
  const tried = new Set((await rows<{ a: string; b: string }>(pool, `select a, b from daily_pairs where day > wimble_day() - 30`)).map((p) => p.a + p.b));
  const found = new Map<string, { a: string; b: string; score: number; sides: number }>();
  const bestOf = async (person: (typeof active)[number]) => {
    const me = { ...minds.get(person.id)!, online: false, idleDays: person.idle, reply: person.reply, care: person.care };
    const list = (await rivalsOf(await seekerOf(person.id), 150, 3))
      // Birinin çoktan beğenmiş olması çifti etkilemez, yoksa bugünün eşleşmesi gizli beğeniyi ele verirdi.
      .filter((p) => awake.has(p.id) && !p.again && !p.likedYou)
      .map((p) => {
        const [a, b] = me.id < p.id ? [me.id, p.id] : [p.id, me.id];
        return { a, b, score: pairScore(me, { ...p, online: false }, model) };
      })
      .filter((p) => !tried.has(p.a + p.b)).sort((x, y) => y.score - x.score);
    return list.slice(0, Math.min(BEST.most, Math.ceil(list.length * BEST.share)));
  };
  for (let i = 0; i < active.length; i += AT_ONCE) {
    for (const p of (await Promise.all(active.slice(i, i + AT_ONCE).map(bestOf))).flat()) {
      found.set(p.a + p.b, { ...p, sides: (found.get(p.a + p.b)?.sides ?? 0) + 1 });
    }
  }
  const pairs = pairUp([...found.values()].filter((p) => p.sides === 2));
  return transaction(async (db) => {
    // Birden çok sunucu aynı anda denerse yalnızca ilki yazar.
    await db.query('select pg_advisory_xact_lock(727402)');
    if (await one(db, 'select 1 from daily_pairs where day = $1', [today!.day])) return 0;
    await db.query('insert into daily_pairs (day, a, b) select $1, * from unnest($2::uuid[], $3::uuid[])', [today!.day, pairs.map((p) => p.a), pairs.map((p) => p.b)]);
    return pairs.length;
  });
}

// Zamanlama --------------------------------------------------------------------

/**
 * Özetleri 5 dakikada bir, ortak modeli günde bir, günün eşleşmesini her sabah tazeler. İlk tur kalabalıkta dakikalar sürebilir;
 * `ready` onun bittiğini bildirir. O sırada Keşfet, veritabanında duran son özetlerle çalışır.
 */
export function startRanker(onError: (error: unknown) => void): { ready: Promise<void>; stop: () => void } {
  let since: Date | null = null;
  let paired = '';
  let taught = 0;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const from = new Date();
      // Günde bir herkes baştan: zamanla eskiyen beğeniler ve geri alınan kaydırmalar da düşsün.
      const daily = Date.now() - taught > 86_400_000;
      await refreshStats(daily ? null : since);
      since = new Date(from.getTime() - 60_000);
      if (daily) {
        await refreshModel();
        taught = Date.now();
      }
      const { day } = (await one<{ day: string }>(pool, 'select wimble_day() as day'))!;
      if (day !== paired) {
        await makeDailyPairs();
        await pool.query(`delete from daily_pairs where day < wimble_day() - 60`);
        paired = day;
      }
    } finally {
      busy = false;
    }
  };
  const ready = tick().catch(onError);
  const timer = setInterval(() => tick().catch(onError), 300_000);
  return { ready, stop: () => clearInterval(timer) };
}
