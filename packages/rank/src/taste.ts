import { INTENTS, INTERESTS, type Intent } from '@wimble/shared';

/** Bir kişinin sıralamada kullanılan özellikleri. Cinsiyet, semt adı, ad, fotoğraf ve ödeme bilerek yoktur. */
export type Traits = {
  id: string;
  age: number;
  intent: Intent;
  interests: readonly string[];
  verified: boolean;
  /** Profilin doluluğu, 0 ile 1 arası. */
  full: number;
  /** Beklenenden ne kadar çok ya da az beğenildiği (logaritma). Yeni kişide 0. */
  appeal: number;
};
/** Bir kişinin beğeni eğilimi. Boşsa herkesin ortalaması kullanılır. */
export type Mind = Traits & { weights: readonly number[] | null };

const FIXED = ['base', 'common', 'intent', 'near', 'ageGap', 'ageDir', 'full', 'verified', 'appeal', 'met'] as const;
type Name = (typeof FIXED)[number];
const INTENT_AT = FIXED.length;
const INTEREST_AT = INTENT_AT + INTENTS.length;
export const SIZE = INTEREST_AT + INTERESTS.length;
export const interestAt = (interest: string) => {
  const i = (INTERESTS as readonly string[]).indexOf(interest);
  return i < 0 ? -1 : INTEREST_AT + i;
};

const vector = (named: Record<Name, number>, intents: number, interests: number) =>
  [...FIXED.map((n) => named[n]), ...INTENTS.map(() => intents), ...INTERESTS.map(() => interests)];

/**
 * Hiç veri yokken kullanılan ağırlıklar. Bunlar ölçüm değil, başlangıç tahminidir:
 * yeterli kaydırma birikince sunucu bunları gerçek kaydırmalardan yeniden hesaplar.
 */
export const DEFAULTS: readonly number[] = vector(
  { base: -2, common: 0.9, intent: 0.6, near: 0.8, ageGap: -0.35, ageDir: 0, full: 0.6, verified: 0.25, appeal: 0.7, met: 0.8 }, 0, 0);
/** Kişinin kendi kaydırmaları ağırlıkları ne kadar oynatabilir (önsel dağılımın genişliği). */
export const PERSONAL_FREEDOM: readonly number[] = vector(
  { base: 0.8, common: 0.5, intent: 0.4, near: 0.5, ageGap: 0.3, ageDir: 0.5, full: 0.3, verified: 0.3, appeal: 0.3, met: 0.3 }, 0.45, 0.45);
/** Ortak model tek tek ilgi alanlarını öğrenmez; yoksa "yoga sevenler" gibi bütün bir grup herkes için geriye düşerdi. */
export const GLOBAL_FREEDOM: readonly number[] = vector(
  { base: 1, common: 0.6, intent: 0.6, near: 0.6, ageGap: 0.3, ageDir: 0.02, full: 0.5, verified: 0.3, appeal: 0.4, met: 0.5 }, 0.02, 0.02);

/** Hangi iki niyet yan yana yürür. -1 ters düşer, 1 aynı şeyi arar. */
const INTENT_FIT: Record<Intent, Record<Intent, number>> = {
  serious: { serious: 1, open: 0.2, casual: -1, friends: -0.2 },
  open: { serious: 0.2, open: 0.7, casual: 0.4, friends: 0.3 },
  casual: { serious: -1, open: 0.4, casual: 1, friends: -0.3 },
  friends: { serious: -0.2, open: 0.3, casual: -0.3, friends: 1 },
};
/** 0 km'de 1, 1000 km ve ötesinde 0. Yakında birkaç kilometre çok, uzakta az fark eder. */
export const nearness = (km: number) => Math.max(0, 1 - Math.log1p(km) / Math.log(1001));
export const sharedOf = (a: Pick<Traits, 'interests'>, b: Pick<Traits, 'interests'>) => a.interests.filter((i) => b.interests.includes(i));
const clip = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/**
 * `i` kişisi `j` kişisine bakarken gördüğü özellikler.
 * `rare`: her ilgi alanının ne kadar ender olduğu. İkinizin de tavla sevmesi, kahve sevmesinden daha çok şey söyler.
 */
export function featuresOf(i: Traits, j: Traits, at: { km: number; met: boolean; rare?: readonly number[] | null }): number[] {
  const x = new Array<number>(SIZE).fill(0);
  const common = sharedOf(i, j).reduce((sum, name) => sum + (at.rare?.[interestAt(name) - INTEREST_AT] ?? 1), 0);
  const older = (j.age - i.age) / 10;
  x[0] = 1;
  x[1] = Math.min(1.5, common / 2.5);
  x[2] = INTENT_FIT[i.intent][j.intent];
  x[3] = nearness(at.km);
  x[4] = Math.min(2.5, Math.abs(older));
  x[5] = clip(older, 2);
  x[6] = j.full;
  x[7] = j.verified ? 1 : 0;
  x[8] = clip(j.appeal, 1.5);
  x[9] = at.met ? 1 : 0;
  x[INTENT_AT + INTENTS.findIndex((n) => n.id === j.intent)] = 1;
  for (const name of j.interests) {
    const k = interestAt(name);
    if (k >= 0) x[k] = 1;
  }
  return x;
}

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
export function dot(w: readonly number[], x: readonly number[]) {
  let sum = 0;
  for (let k = 0; k < SIZE; k++) sum += w[k]! * x[k]!;
  return sum;
}

export type Sample = { x: number[]; liked: boolean; weight: number };

/**
 * Lojistik regresyon, önsel dağılıma çekerek (Newton yöntemi). Az veride `prior` olduğu gibi kalır,
 * veri çoğaldıkça gerçek seçimler ağır basar; tek bir kaydırma sıralamayı altüst edemez.
 */
export function fit(samples: Sample[], prior: readonly number[], freedom: readonly number[]): number[] {
  const n = SIZE;
  const pull = freedom.map((f) => 1 / (f * f));
  const w = [...prior];
  for (let round = 0; round < 12; round++) {
    const gradient = w.map((v, k) => pull[k]! * (prior[k]! - v));
    const curve = Array.from({ length: n }, (_, r) => {
      const row = new Float64Array(n);
      row[r] = pull[r]!;
      return row;
    });
    for (const s of samples) {
      const p = sigmoid(dot(w, s.x));
      const miss = s.weight * ((s.liked ? 1 : 0) - p);
      const bend = s.weight * p * (1 - p);
      // Çoğu özellik sıfırdır, yalnızca dolu olanlar gezilir.
      const on: number[] = [];
      for (let k = 0; k < n; k++) if (s.x[k] !== 0) on.push(k);
      for (const r of on) {
        gradient[r]! += miss * s.x[r]!;
        const row = curve[r]!;
        for (const c of on) if (c <= r) row[c]! += bend * s.x[r]! * s.x[c]!;
      }
    }
    const step = solve(curve, gradient);
    const largest = Math.max(...step.map(Math.abs));
    const damp = largest > 2 ? 2 / largest : 1;
    for (let k = 0; k < n; k++) w[k]! += damp * step[k]!;
    if (largest < 1e-4) break;
  }
  return w;
}

/** Simetrik, artı tanımlı denklem takımı (Cholesky). `a` yalnızca alt üçgeniyle okunur ve üstüne yazılır. */
function solve(a: Float64Array[], b: number[]): number[] {
  const n = b.length;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c <= r; c++) {
      let sum = a[r]![c]!;
      for (let k = 0; k < c; k++) sum -= a[r]![k]! * a[c]![k]!;
      a[r]![c] = r === c ? Math.sqrt(sum) : sum / a[c]![c]!;
    }
  }
  const y = [...b];
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < r; k++) y[r]! -= a[r]![k]! * y[k]!;
    y[r]! /= a[r]![r]!;
  }
  for (let r = n - 1; r >= 0; r--) {
    for (let k = r + 1; k < n; k++) y[r]! -= a[k]![r]! * y[k]!;
    y[r]! /= a[r]![r]!;
  }
  return y;
}

/** Tahminin ne kadar yanıldığı. Küçük olan iyidir. */
export function logLoss(samples: Sample[], w: readonly number[]): number {
  let loss = 0;
  let total = 0;
  for (const s of samples) {
    const p = Math.min(1 - 1e-6, Math.max(1e-6, sigmoid(dot(w, s.x))));
    loss -= s.weight * Math.log(s.liked ? p : 1 - p);
    total += s.weight;
  }
  return total ? loss / total : 0;
}
