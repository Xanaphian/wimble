import { PEOPLE } from '@wimble/demo';
import sharp from 'sharp';
import { expect, test } from 'vitest';
import { photoFile, photoHue } from '../src/tone.ts';

const solid = (background: string) => sharp({ create: { width: 90, height: 120, channels: 3, background } }).jpeg().toBuffer();

test('Fotoğrafın rengi ölçülür, renksiz fotoğraf boş döner', async () => {
  expect(await photoHue(await solid('#808080'))).toBeNull();
  expect(await photoHue(await solid('#2255cc'))).toBeGreaterThan(245);
  expect(await photoHue(await solid('#cc2222'))).toBeLessThan(40);
  expect(photoFile('a', 255)).toBe('a.h255.jpg');
  expect(photoFile('a', null)).toBe('a.jpg');
});

test('Deneme kişilerinin renkleri fotoğraflarıyla aynı', async () => {
  for (const p of PEOPLE) {
    const file = new URL(`../../../packages/demo/photos/${p.photo}-1.jpg`, import.meta.url).pathname;
    expect([p.name, await photoHue(file)]).toEqual([p.name, p.hue]);
  }
});
