// Uydurma bir şehirde eski ve yeni sıralamayı karşılaştırır: npm run sim
// Kişilerin gerçek zevkleri algoritmadan gizlidir ve onun başlangıç ağırlıklarından bağımsız kurulur.
// Sonuçlar gerçek kullanıcıları değil, sıralamanın mantığını sınar; ağırlık değiştirirken önce buraya bakılır.
import { INTENTS, INTERESTS, type Intent } from '@wimble/shared';
import { featuresOf, fit, DEFAULTS, PERSONAL_FREEDOM, rankDeck, type Rival, type Sample } from '../src/index.ts';

const WOMEN = Number(process.env.WOMEN ?? 300);
const MEN = Number(process.env.MEN ?? 450);
/** Etkisi ölçülmek istenen parça kapatılır: OFF=ogrenme, kalabalik, gizli, yeni, gecen ya da yanit. */
const OFF = new Set((process.env.OFF ?? '').split(','));
const DAYS = Number(process.env.DAYS ?? 12);

function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

type Person = Rival & {
  woman: boolean; x: number; y: number;
  /** Algoritmanın görmediği gerçekler. */
  charm: number; likes: Map<string, number>; intentTaste: number; picky: number; habit: number; answers: number;
  last: number; joined: number;
};

function city(seed: number): Person[] {
  const r = random(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  return Array.from({ length: WOMEN + MEN }, (_, i) => {
    const woman = i < WOMEN;
    const interests = [...INTERESTS].sort(() => r() - 0.5).slice(0, 3 + Math.floor(r() * 5));
    const taste = new Map([...INTERESTS].map((name) => [name, r() < 0.25 ? normal() * 0.9 : 0]));
    return {
      id: `k${i}`, woman, age: 20 + Math.floor(r() * 18), intent: INTENTS[Math.floor(r() * INTENTS.length)]!.id as Intent, interests,
      verified: r() < 0.3, full: 0.3 + r() * 0.7, appeal: 0, doubt: 0.58, weights: null, km: 0, district: `s${Math.floor(r() * 12)}`, online: false,
      idleDays: 0, ageDays: 30, seen: 0, waiting: 0, weekly: 0, reply: 0.6, care: 1, likedYou: null, known: false, met: false, room: null, pick: false, again: false,
      x: r() * 30, y: r() * 30, charm: normal(), likes: taste, intentTaste: r() * 1.2, picky: (woman ? -2.3 : -0.4) + normal() * 0.8, habit: 0.15 + r() * 0.8, answers: 0.25 + r() * 0.7,
      last: -Math.floor(r() * 20), joined: r() < 0.2 ? Math.floor(r() * DAYS) : -30,
    };
  });
}

function run(kind: 'eski' | 'yeni', seed: number) {
  const people = city(seed);
  const r = random(seed + 1);
  const swipes = new Map<string, { to: Person; liked: boolean; x: number[]; day: number }[]>(people.map((p) => [p.id, []]));
  const verdict = new Map<string, boolean>();
  const inbox = new Map<string, Set<string>>(people.map((p) => [p.id, new Set()]));
  const exposure = new Map<string, number>(people.map((p) => [p.id, 0]));
  const mates = new Map<string, number>(people.map((p) => [p.id, 0]));
  const talks = new Map<string, number>(people.map((p) => [p.id, 0]));
  const load = new Map<string, number>();
  let likes = 0, matches = 0, chats = 0, got = 0;

  const truth = (a: Person, b: Person) => {
    const km = Math.hypot(a.x - b.x, a.y - b.y);
    const hobby = b.interests.reduce((s, i) => s + a.likes.get(i)!, 0) + 0.3 * a.interests.filter((i) => b.interests.includes(i)).length;
    return sigmoid(a.picky + b.charm + hobby + (a.intent === b.intent ? a.intentTaste : 0) - km / 25 - Math.abs(a.age - b.age) / 12 + b.full - 0.5);
  };
  const answered = new Map<string, [number, number]>(people.map((p) => [p.id, [0, 0]]));

  for (let day = 0; day < DAYS; day++) {
    for (const p of people) {
      const mine = swipes.get(p.id)!;
      p.idleDays = Math.max(0, day - p.last);
      p.ageDays = day - p.joined;
      p.weekly = mine.filter((s) => s.day > day - 7).length;
      p.waiting = inbox.get(p.id)!.size;
      p.seen = exposure.get(p.id)!;
      const [yes, asked] = answered.get(p.id)!;
      p.reply = (yes + 3) / (asked + 5);
    }
    // Beklenen beğeni, bakanların seçiciliğine göre.
    const rate = new Map(people.map((p) => { const s = swipes.get(p.id)!; return [p.id, (s.filter((v) => v.liked).length + 3.5) / (s.length + 10)]; }));
    const tally = new Map<string, [number, number]>(people.map((p) => [p.id, [0, 0]]));
    for (const p of people) for (const s of swipes.get(p.id)!) { const t = tally.get(s.to.id)!; t[0] += Number(s.liked); t[1] += rate.get(p.id)!; }
    for (const p of people) { const [n, e] = tally.get(p.id)!; p.appeal = Math.max(-1.5, Math.min(1.5, Math.log((n + 3) / (e + 3)))); p.doubt = Math.sqrt(1 / (n + 3)); }

    for (const me of people.filter((p) => p.joined <= day && r() < p.habit).sort(() => r() - 0.5)) {
      me.last = day;
      const mine = swipes.get(me.id)!;
      if (kind === 'yeni' && !OFF.has('ogrenme') && mine.length >= 10) {
        me.weights = fit(mine.slice(-300).map((s): Sample => ({ x: s.x, liked: s.liked, weight: 1 })), DEFAULTS, PERSONAL_FREEDOM);
      }
      const seen = new Set(mine.map((s) => s.to.id));
      const pool = people.filter((p) => p.woman !== me.woman && p.joined <= day && !seen.has(p.id) && (kind === 'eski' || OFF.has('gecen') || verdict.get(`${p.id}>${me.id}`) !== false));
      const budget = 8 + Math.floor(r() * 25);
      let deck: Person[];
      if (kind === 'eski') {
        deck = pool.sort((a, b) => (b.last + Number(inbox.get(me.id)!.has(b.id))) - (a.last + Number(inbox.get(me.id)!.has(a.id)))).slice(0, budget);
      } else {
        const byId = new Map(pool.map((p) => [p.id, p]));
        const rivals = pool.map((p): Rival => ({ ...p, km: Math.hypot(me.x - p.x, me.y - p.y), likedYou: !OFF.has('gizli') && inbox.get(me.id)!.has(p.id) ? 'like' : null,
          ...(OFF.has('kalabalik') && { waiting: 0 }), ...(OFF.has('yeni') && { doubt: 0, seen: 999, ageDays: 999 }), ...(OFF.has('yanit') && { reply: 0.6 }) }));
        deck = rankDeck(me, rivals, { day: String(day), swiped: mine.length, size: budget }).map((d) => byId.get(d.id)!);
      }
      for (const you of deck) {
        const liked = r() < truth(me, you);
        mine.push({ to: you, liked, day, x: featuresOf(me, you, { km: Math.hypot(me.x - you.x, me.y - you.y), met: false }) });
        verdict.set(`${me.id}>${you.id}`, liked);
        exposure.set(you.id, exposure.get(you.id)! + 1);
        const waiting = inbox.get(me.id)!.delete(you.id);
        if (!liked) continue;
        likes++;
        if (!waiting) { inbox.get(you.id)!.add(me.id); continue; }
        matches++;
        for (const p of [me, you]) { mates.set(p.id, mates.get(p.id)! + 1); load.set(p.id, (load.get(p.id) ?? 0) + 1); }
        // Aynı anda çok eşleşmesi olan kişi hepsine yetişemez.
        const writes = (p: Person) => r() < p.answers * sigmoid(2 - (load.get(p.id)! - 1) / 6) * (day - p.last > 5 ? 0.2 : 1);
        const [a, b] = [writes(me), writes(you)];
        for (const [p, w, other] of [[me, a, b], [you, b, a]] as const) if (other) { const t = answered.get(p.id)!; t[1]++; if (w) t[0]++; }
        if (a && b) { chats++; for (const p of [me, you]) talks.set(p.id, talks.get(p.id)! + 1); }
      }
    }
    for (const [id, n] of load) load.set(id, n * 0.85);
  }
  for (const p of people) got += Number(talks.get(p.id)! > 0);
  const gini = (list: Person[]) => {
    const v = list.map((p) => exposure.get(p.id)! / Math.max(1, DAYS - Math.max(0, p.joined))).sort((a, b) => a - b);
    const sum = v.reduce((a, b) => a + b, 0);
    return (2 * v.reduce((s, x, i) => s + (i + 1) * x, 0)) / (v.length * sum) - (v.length + 1) / v.length;
  };
  const shown = [...swipes.values()].reduce((s, l) => s + l.length, 0);
  return {
    'kaydırma': shown, 'beğeni %': (100 * likes) / shown, 'eşleşme': matches, 'sohbet': chats, 'sohbeti olan kişi %': (100 * got) / people.length,
    'bin kaydırmada sohbet': (1000 * chats) / shown, 'görünürlük eşitsizliği': (gini(people.filter((p) => p.woman)) + gini(people.filter((p) => !p.woman))) / 2,
    'yeni üyede günlük gösterim': people.filter((p) => p.joined >= 0).reduce((s, p) => s + exposure.get(p.id)! / Math.max(1, DAYS - p.joined), 0) / people.filter((p) => p.joined >= 0).length,
  };
}

const seeds = (process.env.SEEDS ?? '1,2,3').split(',').map(Number);
const mean = (kind: 'eski' | 'yeni') => {
  const all = seeds.map((s) => run(kind, s * 7919));
  return Object.fromEntries(Object.keys(all[0]!).map((k) => [k, all.reduce((s, x) => s + x[k as keyof (typeof all)[0]], 0) / all.length]));
};
const [before, after] = [mean('eski'), mean('yeni')];
console.table(Object.fromEntries(Object.keys(before).map((k) => [k, { eski: +before[k]!.toFixed(2), yeni: +after[k]!.toFixed(2), 'değişim %': +(100 * (after[k]! / before[k]! - 1)).toFixed(0) }])));
