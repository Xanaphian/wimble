import type { Why } from '@wimble/shared';
import { DEFAULTS, dot, featuresOf, interestAt, sharedOf, sigmoid, type Mind } from './taste.ts';

/** Destede gösterilebilecek bir kişi ve onu tartmak için bilinenler. */
export type Rival = Mind & {
  km: number;
  district: string;
  online: boolean;
  /** Uygulamayı en son açmasından bu yana geçen gün. */
  idleDays: number;
  ageDays: number;
  /** Bugüne kadar kaç kişinin önüne çıktığı. */
  seen: number;
  /** `appeal` tahmininin belirsizliği; yeni kişide büyüktür. */
  doubt: number;
  /** Yanıtını bekleyen beğeniler ve haftada kaç kişiye baktığı. */
  waiting: number;
  weekly: number;
  /** Kendisine yazana ne sıklıkla yanıt verdiği, 0 ile 1 arası. */
  reply: number;
  /** Hakkında bekleyen şikâyet varsa 1'den küçük. */
  care: number;
  /** Seni beğendi mi, bunu görmeye hakkın var mı. */
  likedYou: 'like' | 'super' | null;
  known: boolean;
  /** Aynı masada oturdunuz mu. */
  met: boolean;
  room: string | null;
  /** Bugünün eşleşmesi: ikiniz de bugün birbirinizi en üstte görürsünüz. */
  pick: boolean;
  /** Daha önce geçmiştin. */
  again: boolean;
};
export type Ranked = { id: string; why: Why[] };

/** Fotoğraf, yazı ve soru-cevapların ne kadarı dolu. */
export const completeness = (p: { photos: number; bio: boolean; prompts: number }) =>
  Math.min(1, p.photos / 4) * 0.5 + (p.bio ? 0.2 : 0) + Math.min(1, p.prompts / 3) * 0.3;

/** Aynı anahtar her zaman aynı sayıyı verir: liste yenilenince sıra rastgele oynamaz. 0 ile 1 arası. */
function chance(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Aynı biçimde, çan eğrisine dağılan bir sayı. */
const wobble = (key: string) => Math.sqrt(-2 * Math.log(1 - chance(`${key}/a`))) * Math.cos(2 * Math.PI * chance(`${key}/b`));

/**
 * Kalabalık payı. Cevaplayamayacağı kadar beğenisi biriken kişiye bir beğeni daha göndermek ikinizin de işine yaramaz.
 * Beklenen beğeni `m` ise bir beğeninin karşılık bulma payı (1 - e^-m) / m olur.
 */
function headroom(waiting: number, weekly: number): number {
  const m = waiting / Math.max(6, weekly / 4);
  return m < 0.01 ? 1 : Math.max(0.12, (1 - Math.exp(-m)) / m);
}
const awake = (p: Pick<Rival, 'online' | 'idleDays'>) => (p.online ? 1 : Math.max(0.1, 0.9 * 0.5 ** (p.idleDays / 5)));

/** Gizli beğeni bu kadar kesin sayılır; karşı taraf zaten "evet" demiştir. */
const ALREADY_YES = 0.95;
/** Her dört karttan birinde gizli bir beğeni öne alınabilir. Hangisi olduğu hiçbir yerde yazmaz. */
const BLOCK = 4;
/** Her sekiz karttan birinde henüz az kişiye gösterilmiş biri kollanır. */
const FRESH_BLOCK = 8;
export const NEWCOMER = { seen: 25, days: 10 } as const;

type Scored = { p: Rival; taste: number; back: number; rest: number; fair: number };

/**
 * Keşfet sırası. Aranan şey en çok beğenilen kişi değil, ikinizin de beğenip konuşma ihtimali en yüksek olan kişidir:
 *
 *   senin beğenme olasılığın × onun seni beğenme olasılığı × etkin olması × yanıt vermesi × kalabalık payı
 *
 * `swiped`: bugüne kadarki kaydırma sayın. Kart yerleri buna göre sayılır ki listeyi yenilemek sırayı ele vermesin.
 */
export function rankDeck(me: Mind, people: Rival[], at: { day: string; swiped: number; size: number; rare?: readonly number[] | null; common?: readonly number[] | null }): Ranked[] {
  const shared = at.common ?? DEFAULTS;
  const mine = me.weights ?? shared;
  const scored = people.map((p): Scored => {
    const key = `${me.id}/${p.id}/${at.day}`;
    const spot = { km: p.km, met: p.met, rare: at.rare };
    // Az tanınan kişinin beğenilme payı bir tahmin olarak çekilir; böylece yeni profiller de şans bulur (Thompson örneklemesi).
    const guess = { ...p, appeal: p.appeal + p.doubt * wobble(`${key}/doubt`) };
    const rest = Math.log(awake(p) * p.reply * headroom(p.waiting, p.weekly) * p.care) + 0.15 * wobble(`${key}/day`) - (p.again ? 8 : 0);
    const taste = Math.log(sigmoid(dot(mine, featuresOf(me, guess, spot))));
    return { p, taste, back: sigmoid(dot(p.weights ?? shared, featuresOf(p, me, spot))), rest, fair: taste + rest };
  });

  const front = scored.filter((s) => s.p.pick || (s.p.known && s.p.likedYou === 'super'))
    .sort((a, b) => Number(b.p.likedYou === 'super' && b.p.known) - Number(a.p.likedYou === 'super' && a.p.known) || b.fair - a.fair);
  const order: Scored[] = front.slice(0, at.size);
  const left = new Set(scored.filter((s) => !order.includes(s)));
  while (order.length < at.size && left.size) {
    const place = at.swiped + order.length;
    const lucky = (block: number, name: string) => Math.floor(chance(`${me.id}/${name}/${Math.floor(place / block)}`) * block) === place % block;
    const likersTurn = lucky(BLOCK, 'liked');
    const newTurn = !likersTurn && lucky(FRESH_BLOCK, 'new');
    const recent = order.slice(-3);
    let best: Scored | null = null;
    let top = -Infinity;
    for (const s of left) {
      // Gizli beğeni yalnızca sırası gelen kartta hesaba katılır, kalan yerlerde herkes gibi tartılır.
      const yes = s.p.likedYou && (s.p.known || likersTurn);
      const back = Math.log(yes ? Math.max(s.back, ALREADY_YES) : s.back) + (yes && s.p.likedYou === 'super' ? 0.7 : 0);
      const fresh = newTurn && !s.p.again && (s.p.seen < NEWCOMER.seen || s.p.ageDays < NEWCOMER.days) ? 1 : 0;
      const same = Math.max(0, ...recent.map((r) => likeness(r.p, s.p)));
      const score = s.fair + back + fresh - 0.5 * same;
      if (score > top) [top, best] = [score, s];
    }
    order.push(best!);
    left.delete(best!);
  }
  return order.map(({ p }) => ({ id: p.id, why: reasons(me, p, mine, shared) }));
}

/** Art arda gelen kartlar birbirinin kopyası gibi durmasın diye iki kişinin benzerliği, 0 ile 1 arası. */
function likeness(a: Rival, b: Rival): number {
  const both = sharedOf(a, b).length;
  const all = a.interests.length + b.interests.length - both;
  return (all ? both / all : 0) * 0.7 + (a.district === b.district ? 0.3 : 0);
}

/**
 * Kişinin neden çıktığı. Yalnızca iki tarafın da zaten görebildiği şeyler yazılır:
 * gizli bir beğeni, şikâyet ya da yanıt alışkanlığı buradan anlaşılmaz.
 */
function reasons(me: Mind, p: Rival, mine: readonly number[], shared: readonly number[]): Why[] {
  const list: Why[] = [];
  if (p.pick) list.push({ kind: 'pick' });
  if (p.met) list.push({ kind: 'met', room: p.room });
  const common = sharedOf(me, p);
  if (common.length) list.push({ kind: 'common', interests: common });
  if (me.intent === p.intent) list.push({ kind: 'intent', intent: p.intent });
  const gain = (i: string) => mine[interestAt(i)]! - shared[interestAt(i)]!;
  const liked = p.interests.filter((i) => !me.interests.includes(i) && interestAt(i) >= 0 && gain(i) > 0.3).sort((a, b) => gain(b) - gain(a))[0];
  if (liked) list.push({ kind: 'taste', interest: liked });
  if (p.ageDays < NEWCOMER.days) list.push({ kind: 'new' });
  if (p.again) list.unshift({ kind: 'again' });
  return list.slice(0, 3);
}

/** Günün eşleşmesi için iki taraflı puan. İki yönden de aynıdır; biri çok istemezse puan düşer. */
export function pairScore(a: Mind & Pick<Rival, 'online' | 'idleDays' | 'reply' | 'care'>, b: Rival, at: { rare?: readonly number[] | null; common?: readonly number[] | null }): number {
  const shared = at.common ?? DEFAULTS;
  const spot = { km: b.km, met: b.met, rare: at.rare };
  const ab = sigmoid(dot(a.weights ?? shared, featuresOf(a, b, spot)));
  const ba = sigmoid(dot(b.weights ?? shared, featuresOf(b, a, spot)));
  return Math.log(ab * ba * awake(a) * awake(b) * a.reply * b.reply * a.care * b.care);
}

/**
 * Herkese en fazla bir kişi düşecek biçimde çiftler kurar. Puan iki yönden aynı olduğu için en yüksekten
 * başlayıp ilerlemek kararlı eşleşmeyi verir: birbirini kendi çiftinden daha çok isteyen iki kişi kalmaz.
 */
export function pairUp<T extends { a: string; b: string; score: number }>(pairs: T[]): T[] {
  const taken = new Set<string>();
  return [...pairs].sort((x, y) => y.score - x.score || (x.a + x.b).localeCompare(y.a + y.b)).filter(({ a, b }) => {
    if (taken.has(a) || taken.has(b)) return false;
    taken.add(a).add(b);
    return true;
  });
}
