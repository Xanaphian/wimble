import { DISTRICTS, inIstanbul, type DistrictId } from '@wimble/shared';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useAppearance } from '@/lib/appearance';
import { Avatar } from '@/ui/Photo';
import { font, type Tone } from '@/ui/theme';
import { Fade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';
import { Far, flat, Ground, palette } from './CityMap';

const Way = Animated.createAnimatedComponent(Path);
/** Yolların çizimi bundan yakında kabalaşır. Bir kilometrenin ekrandaki boyu. */
const CLOSEST = 200;

type Who = { photo: string | null; name: string; district: DistrictId };
type Point = { x: number; y: number };

function Pin({ at, size, who, show }: { at: Point; size: number; who: Who; show: SharedValue<number> }) {
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: show.get() }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: at.x - size / 2, top: at.y - size / 2, borderRadius: size / 2, borderWidth: 4, borderColor: '#fff', backgroundColor: '#fff', boxShadow: '0 10px 22px -4px rgba(0,0,0,0.55)' }, pop]}>
      <Avatar url={who.photo} name={who.name} size={size - 8} />
    </Animated.View>
  );
}

/** Eşleşen iki kişi, seçtikleri semtlerin ya da şehirlerin merkezinde. Aralarına kırmızı bir çizgi çekilir. */
export function MeetMap({ width, height, top, tone, me, other }: { width: number; height: number; top: number; tone: Tone; me: Who; other: Who }) {
  const { scheme } = useAppearance();
  const base = palette[scheme];
  const c = scheme === 'dark' ? { ...base, land: '#2b2a2e', green: '#27382f', small: '#3a393e', mid: '#4a484e', main: '#86807e', halo: tone.ground } : { ...base, halo: tone.card };
  const size = Math.round(Math.min(112, height * 0.21));
  const places = [me, other].map((w) => DISTRICTS.find((d) => d.id === w.district)!);
  const [from, to] = places.map((p) => flat(p.lat, p.lng)) as [Point, Point];
  const same = me.district === other.district;

  // İkisi de adlarıyla birlikte ekrana sığacak kadar yakınlaşır.
  const half = size / 2;
  const room = { w: width - size - 40, h: height - top - size - 136 };
  const scale = Math.min(CLOSEST, room.w / Math.max(0.01, Math.abs(from.x - to.x)), room.h / Math.max(0.01, Math.abs(from.y - to.y)));
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const mid = { x: width / 2, y: top + (height - top) / 2 - 24 };
  const put = (p: Point) => ({ x: mid.x + (p.x - center.x) * scale, y: mid.y + (p.y - center.y) * scale });
  const [a, b] = same ? [{ x: mid.x - size * 0.42, y: mid.y }, { x: mid.x + size * 0.42, y: mid.y }] as const : [put(from), put(to)] as const;

  const city = places.every((p) => inIstanbul(p.id));
  const world = scale < 0.25;
  const unit = city ? 100 : world ? 1 : 5;

  // Çizgi kısa kenara doğru hafifçe bükülür.
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const bend = Math.min(60, length * 0.24);
  const curve = { x: (a.x + b.x) / 2 + ((b.y - a.y) / (length || 1)) * bend, y: (a.y + b.y) / 2 - ((b.x - a.x) / (length || 1)) * bend };
  const dash = length * 1.2 + 20;

  const mine = useSharedValue(0);
  const drawn = useSharedValue(0);
  const theirs = useSharedValue(0);
  useEffect(() => {
    const spring = { damping: 13, stiffness: 170 };
    mine.set(withDelay(180, withSpring(1, spring)));
    drawn.set(withDelay(480, withTiming(1, { duration: 520, easing: Easing.inOut(Easing.cubic) })));
    theirs.set(withDelay(same ? 420 : 880, withSpring(1, spring)));
  }, [mine, drawn, theirs, same]);
  const way = useAnimatedProps(() => ({ strokeDashoffset: dash * (1 - drawn.get()) }));

  const labels = same
    ? [{ text: places[0]!.label, x: mid.x, y: mid.y + half + 24 }]
    : [a, b].map((p, i) => {
      const above = p.y < (i ? a : b).y;
      const text = places[i]!.label;
      const edge = text.length * 4.6 + 10;
      return { text, x: Math.max(edge, Math.min(width - edge, p.x)), y: above ? p.y - half - 11 : p.y + half + 23 };
    });
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: c.land }}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {!city && <Rect width={width} height={height} fill={c.water} />}
        <G transform={`translate(${mid.x - center.x * scale} ${mid.y - center.y * scale}) scale(${scale / unit})`}>
          {city ? <Ground near small={scale > 8} scale={scale} c={c} /> : <Far world={world} scale={scale} c={c} />}
        </G>
        {!same && <Way animatedProps={way} d={`M${a.x} ${a.y}Q${curve.x} ${curve.y} ${b.x} ${b.y}`} fill="none" stroke="#FF3D55" strokeWidth={5} strokeLinecap="round" strokeDasharray={[dash, dash]} />}
        {labels.map((l) => {
          const text = { x: l.x, y: l.y, textAnchor: 'middle', fontFamily: font.bold, fontSize: 16 } as const;
          return <G key={l.text}><SvgText {...text} fill="none" stroke={c.halo} strokeWidth={4.5} strokeLinejoin="round">{l.text}</SvgText><SvgText {...text} fill={tone.ink}>{l.text}</SvgText></G>;
        })}
      </Svg>
      <Fade height={56} color={tone.ground} />
      <Pin at={a} size={size} who={me} show={mine} />
      <Pin at={b} size={size} who={other} show={theirs} />
      {/* Veri lisansı kaynağın yazılmasını ister. */}
      <Txt v="tiny" c={tone.muted} style={{ position: 'absolute', right: 14, bottom: 4, fontSize: 10, lineHeight: 13 }}>© OpenStreetMap</Txt>
    </View>
  );
}
