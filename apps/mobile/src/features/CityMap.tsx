import { ANYWHERE, cityOf, countiesOf, DISTANCES, DISTRICTS, type DistrictId } from '@wimble/shared';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useAppearance } from '@/lib/appearance';
import { IconButton } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { Minus, Plus } from '@/ui/icons';
import { Avatar } from '@/ui/Photo';
import { color, font } from '@/ui/theme';
import { Fade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';
import { Far, flat, Ground, palette } from './Ground';

/** Halkanın ekrandaki yarıçapı: uzaklık arttıkça büyür, harita da birlikte uzaklaşır. */
const SMALL = 54;
const MIN = DISTANCES[0];
/** Sınırsız seçilince haritanın gösterdiği uzaklık. */
const EDGE = 1400;
/** Tutamaç bir sonraki durağa geçmek için bu kadar çekilir. */
const STOP = 10;
const GROW = Math.log(EDGE / MIN);
/** Ortadaki fotoğraf uzaklaştıkça küçülür, geniş haritada şehirleri kapatmaz. */
const faceAt = (km: number) => Math.round(46 - 22 * Math.min(1, Math.log(km / MIN) / Math.log(30)));
/** Halkadaki tutamağın yönü. */
const ANGLE = 0.72;

type Place = { label: string; lat: number; lng: number; sea?: boolean; /** Görünmeye başladığı uzaklık. */ from: number; small?: boolean };
const PLACES: Place[] = [
  { label: 'Marmara Denizi', lat: 40.82, lng: 28.75, sea: true, from: 25 }, { label: 'Karadeniz', lat: 41.42, lng: 29.2, sea: true, from: 35 },
  { label: 'İzmir Körfezi', lat: 38.52, lng: 26.76, sea: true, from: 20 }, { label: 'Antalya Körfezi', lat: 36.7, lng: 30.9, sea: true, from: 20 },
  { label: 'Akdeniz', lat: 36.45, lng: 34.75, sea: true, from: 25 }, { label: 'Akdeniz', lat: 36.1, lng: 31.1, sea: true, from: 50 },
  { label: 'İskenderun Körfezi', lat: 36.68, lng: 35.85, sea: true, from: 25 }, { label: 'Karadeniz', lat: 41.6, lng: 36.55, sea: true, from: 25 },
  { label: 'Karadeniz', lat: 41.35, lng: 39.3, sea: true, from: 25 }, { label: 'Ege Denizi', lat: 37.9, lng: 26.4, sea: true, from: 50 },
  { label: 'Tuz Gölü', lat: 38.78, lng: 33.4, sea: true, from: 50 }, { label: 'Van Gölü', lat: 38.63, lng: 42.85, sea: true, from: 25 },
  { label: 'Adalar', lat: 40.866, lng: 29.105, from: 8 }, { label: 'Silivri', lat: 41.074, lng: 28.247, from: 45 }, { label: 'Şile', lat: 41.176, lng: 29.613, from: 40 },
  { label: 'Çorlu', lat: 41.159, lng: 27.8, from: 70 }, { label: 'İstanbul', lat: 41.01, lng: 28.98, from: 60 },
];
const BIG = ['istanbul', 'ankara', 'izmir', 'antalya', 'trabzon', 'erzurum', 'diyarbakir', 'van', 'konya', 'adana', 'samsun', 'gaziantep', 'kayseri', 'sivas', 'bursa', 'eskisehir', 'malatya', 'edirne'];
/** Geniş haritadaki adlar; önce büyük şehirler yazılır, kalan boşluğa ötekiler sığar. */
const FAR: Place[] = [
  { label: 'İstanbul', lat: 41.01, lng: 28.98, from: 0 },
  ...DISTRICTS.filter((d) => BIG.includes(d.id)).sort((a, b) => BIG.indexOf(a.id) - BIG.indexOf(b.id)).map((d) => ({ ...d, from: 0 })),
  { label: 'Karadeniz', lat: 43.2, lng: 34.2, sea: true, from: 200 }, { label: 'Akdeniz', lat: 34.6, lng: 30.5, sea: true, from: 200 }, { label: 'Ege Denizi', lat: 38.7, lng: 25.2, sea: true, from: 150 },
  ...[['Atina', 37.98, 23.73], ['Berlin', 52.52, 13.4], ['Roma', 41.9, 12.5], ['Kahire', 30.04, 31.24], ['Kiev', 50.45, 30.52], ['Bakü', 40.41, 49.87], ['Moskova', 55.75, 37.62], ['Tahran', 35.69, 51.39], ['Viyana', 48.21, 16.37], ['Sofya', 42.7, 23.32], ['Bükreş', 44.43, 26.1], ['Tiflis', 41.69, 44.8], ['Lefkoşa', 35.18, 33.36], ['Bağdat', 33.31, 44.37]]
    .map(([label, lat, lng]) => ({ label: label as string, lat: lat as number, lng: lng as number, from: 300 })),
  ...DISTRICTS.filter((d) => cityOf(d.id) === d && !BIG.includes(d.id)).map((d) => ({ ...d, from: 0, small: true })),
];

/** Bundan yakında ilçe ve semtlerin adı yazılır, ilçesi olan şehrin kendi adı yazılmaz. */
const CLOSE = 60;
const CITIES: Place[] = DISTRICTS.filter((d) => cityOf(d.id) === d).map((d) => ({ ...d, from: countiesOf(d.id).length ? CLOSE : 0 }));
const PARTS = DISTRICTS.filter((d) => cityOf(d.id) !== d);

/** Hedefe yumuşak yaklaşan değer; harita sıçramadan yakınlaşır. */
function useGlide(target: number) {
  const [value, setValue] = useState(target);
  const now = useRef(target);
  useEffect(() => {
    let frame = 0;
    const step = () => {
      const left = target - now.current;
      now.current = Math.abs(left) < 0.004 ? target : now.current + left * 0.2;
      setValue(now.current);
      if (now.current !== target) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

/** Seçilen yerin çevresinin gerçek haritası. Halka seçilen uzaklıktır; çekerek, iki parmakla ya da düğmelerle değişir. */
export function CityMap({ width, height, top, district, photo, name, km, onChange }: {
  width: number; height: number; /** Saat ve pilin altında kalan pay. */ top: number; district: DistrictId; photo: string | null; name: string;
  km: number; onChange: (km: number) => void;
}) {
  const c = palette[useAppearance().scheme];
  const mid = { x: width / 2, y: top + (height - top) / 2 - 8 };
  const shown = Math.exp(useGlide(Math.log(Math.min(km, EDGE))));
  const span = Math.max(8, Math.min(128, width / 2 - 68, (height - top) / 2 - 14) - SMALL);
  const ring = SMALL + (span * Math.log(shown / MIN)) / GROW;
  /** Bir kilometrenin ekrandaki boyu. */
  const scale = ring / shown;
  const knob = { x: mid.x + ring * Math.cos(ANGLE), y: mid.y + ring * Math.sin(ANGLE) };
  const face = faceAt(shown);
  const close = shown < 101;
  const world = shown > 450;
  const anywhere = km >= ANYWHERE;
  const home = DISTRICTS.find((d) => d.id === district)!;
  const center = flat(home.lat, home.lng);
  const at = (p: { lat: number; lng: number }) => {
    const f = flat(p.lat, p.lng);
    return { x: mid.x + (f.x - center.x) * scale, y: mid.y + (f.y - center.y) * scale };
  };

  // Üst üste binen ad yazılmaz; önce uzaktaki semt yazılır, ortası zaten kalabalık.
  const placed = [{ x: mid.x, y: mid.y, w: face + 6, h: face + 6 }, { x: 36, y: top + 30, w: 56, h: 52 }, { x: width - 36, y: mid.y, w: 56, h: 108 }, { x: knob.x, y: knob.y, w: 34, h: 34 }];
  const labels = [
    ...(close ? [...PLACES, ...CITIES] : FAR).filter((p) => !(Math.abs(p.lat - home.lat) < 0.1 && Math.abs(p.lng - home.lng) < 0.1) && shown >= p.from && !(p.small && world) && !(p.label === 'Adalar' && shown > 40)).map((p) => ({ ...p, ...at(p), dot: !p.sea })),
    ...(shown < CLOSE ? PARTS : []).filter((d) => d.id !== district).map((d) => ({ ...d, ...at(d), sea: false, dot: true })).sort((a, b) => Math.hypot(b.x - mid.x, b.y - mid.y) - Math.hypot(a.x - mid.x, a.y - mid.y)),
  ].filter((p) => {
    const box = { x: p.x, y: p.y - 7, w: p.label.length * 7 + 8, h: 26 };
    if (box.x - box.w / 2 < 4 || box.x + box.w / 2 > width - 4 || p.y < top + 14 || p.y > height - 44) return false;
    if (placed.some((o) => Math.abs(o.x - box.x) < (o.w + box.w) / 2 && Math.abs(o.y - box.y) < (o.h + box.h) / 2)) return false;
    placed.push(box);
    return true;
  });

  const change = (n: number) => {
    if (n === km) return;
    haptic.select();
    onChange(n);
  };
  const start = useRef(km);
  const pinch = Gesture.Pinch().runOnJS(true).onBegin(() => { start.current = Math.min(km, EDGE); }).onUpdate((e) => {
    // Duraklar arasındaki geçiş, ekranda göründüğü gibi oranla ölçülür.
    const gap = (d: number) => Math.abs(Math.log((Math.min(d, EDGE) * e.scale) / start.current));
    change(DISTANCES.reduce<number>((best, d) => (gap(d) < gap(best) ? d : best), MIN));
  });
  // Tutamaçta her durak aynı yol kadar sürer; küçük halkada da tek tek seçilebilir.
  const pull = Gesture.Pan().runOnJS(true).hitSlop(8).activeOffsetX([-3, 3]).failOffsetY([-24, 24])
    .onBegin(() => { start.current = DISTANCES.reduce<number>((best, d, i) => (Math.abs(d - km) < Math.abs(DISTANCES[best]! - km) ? i : best), 0); })
    .onUpdate((e) => {
      const moved = Math.round((e.translationX * Math.cos(ANGLE) + e.translationY * Math.sin(ANGLE)) / STOP);
      change(DISTANCES[Math.max(0, Math.min(DISTANCES.length - 1, start.current + moved))]!);
    });
  const next = DISTANCES.find((d) => d > km) ?? ANYWHERE;
  const previous = DISTANCES.findLast((d) => d < km) ?? MIN;
  return (
    <GestureDetector gesture={pinch}>
      <View style={{ width, height, overflow: 'hidden', backgroundColor: c.land }}>
        <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Rect width={width} height={height} fill={c.water} />
          <G transform={`translate(${mid.x - center.x * scale} ${mid.y - center.y * scale}) scale(${scale})`}>
            {close
              ? <Ground view={[center.x - mid.x / scale, center.y - mid.y / scale, center.x + (width - mid.x) / scale, center.y + (height - mid.y) / scale]} near={shown <= 16} small={shown <= 9} scale={scale} c={c} />
              : <Far world={world} scale={scale} c={c} />}
          </G>
          {/* Halkanın dışı geri çekilir; sınır yoksa her yer aynı parlaklıktadır. */}
          {!anywhere && <Path d={`M0 0H${width}V${height}H0Z M${mid.x - ring} ${mid.y}a${ring} ${ring} 0 1 0 ${ring * 2} 0a${ring} ${ring} 0 1 0 ${-ring * 2} 0Z`} fillRule="evenodd" fill={color.ground} fillOpacity={0.36} />}
          <Circle cx={mid.x} cy={mid.y} r={ring} fill={color.accent} fillOpacity={anywhere ? 0 : 0.08} stroke={color.accent} strokeOpacity={anywhere ? 0.4 : 1} strokeWidth={2.5} />
          {labels.map((p) => {
            const inside = anywhere || Math.hypot(p.x - mid.x, p.y - mid.y) <= ring;
            const text = { x: p.x, y: p.dot ? p.y - 9 : p.y, textAnchor: 'middle', fontFamily: p.sea ? font.body : font.bold, fontSize: 12.5, fontStyle: p.sea ? 'italic' : 'normal' } as const;
            return (
              <G key={`${p.label}${p.lat}`} opacity={inside || p.sea ? 1 : 0.65}>
                {p.dot && <Circle cx={p.x} cy={p.y} r={inside ? 4.5 : 3.5} fill={inside ? color.accent : color.muted} stroke={c.halo} strokeWidth={2} />}
                {!p.sea && <SvgText {...text} fill="none" stroke={c.halo} strokeWidth={3.5} strokeLinejoin="round">{p.label}</SvgText>}
                <SvgText {...text} fill={p.sea ? c.sea : color.ink}>{p.label}</SvgText>
              </G>
            );
          })}
        </Svg>
        <Fade height={44} color={color.ground} />
        <View style={{ position: 'absolute', left: mid.x - face / 2, top: mid.y - face / 2 }} pointerEvents="none"><Avatar url={photo} name={name} size={face} border={color.ink} /></View>
        <GestureDetector gesture={pull}>
          {/* Kaydırıcı aynı işi ekran okuyucuyla da yapar. */}
          <View aria-hidden testID="halka" style={{ position: 'absolute', left: knob.x - 22, top: knob.y - 22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color.accent, borderWidth: 4, borderColor: c.halo, boxShadow: '0 2px 8px rgba(0,0,0,0.3)' }} />
          </View>
        </GestureDetector>
        <View style={{ position: 'absolute', right: 14, top: mid.y - 48, gap: 8 }}>
          <IconButton icon={Plus} label="Haritayı yakınlaştır, uzaklığı azalt" ground={color.raised} onPress={() => change(previous)} />
          <IconButton icon={Minus} label="Haritayı uzaklaştır, uzaklığı artır" ground={color.raised} onPress={() => change(next)} />
        </View>
        {/* Veri lisansı kaynağın yazılmasını ister. */}
        <Txt v="tiny" c={color.muted} style={{ position: 'absolute', right: 14, bottom: 4, fontSize: 10, lineHeight: 13 }}>© OpenStreetMap</Txt>
      </View>
    </GestureDetector>
  );
}
