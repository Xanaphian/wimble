import { memo } from 'react';
import { G, Path, Rect } from 'react-native-svg';
import boxes from '../../assets/harita/kutular.json';
import wide from '../../assets/harita/uzak.json';

/** Haritanın düzlemi: 41 kuzey, 29 doğudan kilometre olarak uzaklık. `scripts/harita/ciz.py` ile aynı. */
export const flat = (lat: number, lng: number) => ({ x: (lng - 29) * 111.32 * Math.cos((41 * Math.PI) / 180), y: -(lat - 41) * 111.32 });

export const palette = {
  dark: { land: '#232c40', water: '#0b1c3b', green: '#20393c', small: '#323d56', mid: '#414e6c', main: '#7182ad', halo: '#111827', sea: '#7088b8' },
  light: { land: '#f1f2f5', water: '#bcd3f1', green: '#d3e7d6', small: '#ffffff', mid: '#ffffff', main: '#a9b9dc', halo: '#ffffff', sea: '#5572a6' },
};
type Colors = typeof palette.dark;
type Tile = { water: string; green: string; main: string; mid: string };
type Sheet = Tile & { small: string };
type City = keyof typeof boxes.cities;
/** Sol, üst, sağ, alt; kilometre. */
type Box = readonly [number, number, number, number];

// Çizimler ilk gerektiğinde okunur; açılışta yalnızca hangisinin nereyi kapladığı bilinir.
const country = (): Record<string, Tile> => require('../../assets/harita/turkiye.json');
const sheets: Record<City, () => Sheet> = {
  istanbul: () => require('../../assets/harita/istanbul.json'),
  ankara: () => require('../../assets/harita/ankara.json'),
  izmir: () => require('../../assets/harita/izmir.json'),
  bursa: () => require('../../assets/harita/bursa.json'),
  antalya: () => require('../../assets/harita/antalya.json'),
  konya: () => require('../../assets/harita/konya.json'),
  adana: () => require('../../assets/harita/adana.json'),
  sanliurfa: () => require('../../assets/harita/sanliurfa.json'),
  gaziantep: () => require('../../assets/harita/gaziantep.json'),
  kocaeli: () => require('../../assets/harita/kocaeli.json'),
  mersin: () => require('../../assets/harita/mersin.json'),
  diyarbakir: () => require('../../assets/harita/diyarbakir.json'),
  hatay: () => require('../../assets/harita/hatay.json'),
  manisa: () => require('../../assets/harita/manisa.json'),
  kayseri: () => require('../../assets/harita/kayseri.json'),
  samsun: () => require('../../assets/harita/samsun.json'),
};
const cities = Object.entries(boxes.cities) as unknown as [City, Box][];
const meets = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
/** Burada sokağa yakın bir çizim var mı? */
export const drawnClose = (p: { x: number; y: number }) => cities.some(([, b]) => meets(b, [p.x, p.y, p.x, p.y]));

const Land = ({ box, c }: { box: Box; c: Colors }) => <Rect x={box[0]} y={box[1]} width={box[2] - box[0]} height={box[3] - box[1]} fill={c.land} />;
const road = { fill: 'none', strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/**
 * 100 kilometreye kadar olan harita: kıyı, orman ve yollar. Altta bütün Türkiye'nin sade çizimi durur,
 * yakında büyük şehirlerin ayrıntılı çizimi üstüne gelir. Yalnızca `view` içine düşen parçalar çizilir.
 */
export const Ground = memo(function Ground({ view, near, small, scale, c }: { view: Box; near: boolean; small: boolean; scale: number; c: Colors }) {
  const { side, tiles } = boxes;
  const keys: string[] = [];
  for (let x = Math.floor(view[0] / side); x * side < view[2]; x++) for (let y = Math.floor(view[1] / side); y * side < view[3]; y++) keys.push(`${x}_${y}`);
  const drawn = country();
  const covered = tiles as unknown as Box;
  const inside = view[0] >= covered[0] && view[1] >= covered[1] && view[2] <= covered[2] && view[3] <= covered[3];
  return (
    <>
      {!inside && <Far world={false} scale={scale} c={c} />}
      <Land box={covered} c={c} />
      <G transform="scale(0.05)">
        {keys.map((key) => {
          const t = drawn[key];
          return t && (
            <G key={key}>
              <Path d={t.green} fill={c.green} fillRule="evenodd" />
              <Path d={t.water} fill={c.water} fillRule="evenodd" />
              {scale > 2 && <Path d={t.mid} stroke={c.mid} strokeWidth={(20 * (small ? 2.2 : 1.2)) / scale} {...road} />}
              <Path d={t.main} stroke={c.main} strokeWidth={(20 * (small ? 3 : near ? 1.8 : 1.4)) / scale} {...road} />
            </G>
          );
        })}
      </G>
      {!near && <G transform="scale(0.2)"><Path d={wide.country.border} fill="none" stroke={c.sea} strokeOpacity={0.75} strokeWidth={5 / scale} strokeLinejoin="round" /></G>}
      {near && cities.filter(([, box]) => meets(box, view)).map(([city, box]) => {
        const s = sheets[city]();
        const px = 100 / scale;
        return (
          <G key={city}>
            <Land box={box} c={c} />
            <G transform="scale(0.01)">
              <Path d={s.green} fill={c.green} fillRule="evenodd" />
              <Path d={s.water} fill={c.water} fillRule="evenodd" />
              {small && <Path d={s.small} stroke={c.small} strokeWidth={1.4 * px} {...road} />}
              <Path d={s.mid} stroke={c.mid} strokeWidth={(small ? 2.2 : 1.2) * px} {...road} />
              <Path d={s.main} stroke={c.main} strokeWidth={(small ? 3 : 1.8) * px} {...road} />
            </G>
          </G>
        );
      })}
    </>
  );
});

/** 100 kilometreden uzağı: kıyı, göl, sınır ve ana yollar. */
export const Far = memo(function Far({ world, scale, c }: { world: boolean; scale: number; c: Colors }) {
  const set = world ? wide.world : wide.country;
  const px = set.unit / scale;
  return (
    <G transform={`scale(${1 / set.unit})`}>
      <Path d={set.land} fill={c.land} fillRule="evenodd" />
      <Path d={set.lakes} fill={c.water} fillRule="evenodd" />
      {!!set.main && <Path d={set.main} fill="none" stroke={c.main} strokeOpacity={0.6} strokeWidth={(scale > 1.5 ? 1.6 : 0.9) * px} strokeLinejoin="round" strokeLinecap="round" />}
      <Path d={set.border} fill="none" stroke={c.sea} strokeOpacity={0.75} strokeWidth={px} strokeLinejoin="round" />
    </G>
  );
});
