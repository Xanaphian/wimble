import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { patchesOf, scramble, veil, type Patches } from '../src/veil.ts';

const DIR = new URL('../../../packages/demo/photos/', import.meta.url);
const files = (await readdir(DIR)).filter((f) => f.endsWith('.jpg'));
const people = await Promise.all(files.map(async (f) => patchesOf(await readFile(new URL(f, DIR)))));

/** Karıştırmanın nasıl yapıldığını bilen ama gizli sayıyı bilmeyen biri: her fotoğraf için ne kadar uyduğuna bakar. */
function misfit(seen: Patches, guess: Patches): number {
  const sides = [false, true].map((mirrored) => (['light', 'warmth'] as const).reduce((sum, part) => {
    const [all, each] = part === 'light' ? [40, 14] : [20, 7];
    const rest = seen.map((p, i) => p[part] - 0.35 * guess[mirrored ? i ^ 1 : i]![part]);
    const mean = rest.reduce((a, b) => a + b) / 6;
    return sum + rest.reduce((a, b) => a + (b - mean) ** 2, 0) / (each ** 2 / 3) + mean ** 2 / (all ** 2 / 3 + each ** 2 / 18);
  }, 0));
  return Math.min(...sides);
}

test('kilitli resim, fotoğraflarla karşılaştırılarak kime ait olduğu bulunacak kadar şey söylemez', () => {
  let right = 0;
  const rounds = 150;
  for (let round = 0; round < rounds; round++) for (const [i, person] of people.entries()) {
    const seen = scramble(person, randomUUID()).patches;
    const scores = people.map((p) => misfit(seen, p));
    if (scores.indexOf(Math.min(...scores)) === i) right++;
  }
  // Yirmi iki fotoğrafta rastgele tahmin %5 tutar. Eski bulanıklıkta bu sayı %100'dü.
  expect(right / (rounds * people.length)).toBeLessThan(0.13);
});

test('aynı beğeninin resmi hep aynıdır, başka beğeninin resmi başkadır', async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  expect(await veil(people[0]!, a)).toBe(await veil(people[0]!, a));
  expect(await veil(people[0]!, a)).not.toBe(await veil(people[0]!, b));
});
