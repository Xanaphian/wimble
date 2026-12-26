import { cityOf, countiesOf, DISTRICTS, inIstanbul, kmBetween, placeName } from '@wimble/shared';
import { expect, test } from 'vitest';
import { pool } from '../src/db.ts';
import { call, person, useApp } from './helpers.ts';

useApp();

test('her yerin kimliği tektir, ilçe kendi ilinin içindedir', () => {
  expect(new Set(DISTRICTS.map((d) => d.id)).size).toBe(DISTRICTS.length);
  for (const d of DISTRICTS.filter((x) => x.id.includes('-'))) {
    const city = cityOf(d.id);
    expect(city, d.id).not.toBeNull();
    expect(kmBetween(d.id, city!.id), d.id).toBeLessThan(190);
  }
  expect(countiesOf('ankara')).toHaveLength(25);
  expect(countiesOf('izmir')).toHaveLength(30);
  expect(countiesOf('van')).toEqual([]);
  expect(cityOf('moda')).toBeNull();
  // 39 ilçe ve 6 semt.
  expect(DISTRICTS.filter((d) => inIstanbul(d.id))).toHaveLength(45);
  expect(cityOf('esenyurt')).toBeNull();
  expect(kmBetween('esenyurt', 'kadikoy')).toBe(30);
});

test('uzaktaki ilçe şehriyle yazılır, yakındaki yalnız', () => {
  expect(placeName('mersin-yenisehir')).toBe('Yenişehir, Mersin');
  expect(placeName('mersin-yenisehir', 8)).toBe('Yenişehir');
  expect([placeName('ankara'), placeName('moda')]).toEqual(['Ankara', 'Moda']);
});

test('ilçe seçenin yalnızca ilçe merkezi saklanır, uzaklık oradan ölçülür', async () => {
  const ada = await person('Ada', { district: 'ankara-cankaya' });
  const can = await person('Can', { district: 'ankara-kecioren' });
  const eski = await person('Ece', { district: 'ankara' });
  const { rows } = await pool.query('select district, lat, lng from users where id = $1', [ada.id]);
  const { lat, lng } = DISTRICTS.find((d) => d.id === 'ankara-cankaya')!;
  expect(rows[0]).toMatchObject({ district: 'ankara-cankaya', lat, lng });
  const seen = (await call('GET', '/discover', ada.token)).body as { id: string; distanceKm: number; district: string }[];
  expect(seen.map((p) => p.id).sort()).toEqual([can.id, eski.id].sort());
  expect(seen.find((p) => p.id === can.id)).toMatchObject({ district: 'ankara-kecioren', distanceKm: 10 });
});
