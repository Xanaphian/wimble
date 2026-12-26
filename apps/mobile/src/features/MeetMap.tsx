import { DISTRICTS, kmBetween, placeName, type DistrictId } from '@wimble/shared';
import { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useAppearance } from '@/lib/appearance';
import { Avatar } from '@/ui/Photo';
import { RedHeart } from '@/ui/RedHeart';
import { font, type Tone } from '@/ui/theme';
import { Txt } from '@/ui/Txt';
import { drawnClose, Far, flat, Ground, palette } from './Ground';

const Way = Animated.createAnimatedComponent(Path);
/** Çizim bundan yakında kabalaşır: büyük şehirlerde ve ülkenin kalanında. Bir kilometrenin ekrandaki boyu. */
const CLOSEST = [200, 40] as const;
/** Haritanın alttaki yazılara karışması: yeri ve koyuluğu. Kenarı belli olmasın diye yavaş başlar. */
const MELT = [[0, 0], [0.2, 0.08], [0.4, 0.34], [0.6, 0.72], [0.8, 0.94], [1, 1]] as const;
const MELT_HEIGHT = 170;

type Who = { photo: string | null; name: string; district: DistrictId };
type Point = { x: number; y: number };

function Pin({ at, size, who, show }: { at: Point; size: number; who: Who; show: SharedValue<number> }) {
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: show.get() }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: at.x - size / 2, top: at.y - size / 2, borderRadius: size / 2, borderWidth: 3, borderColor: '#fff', backgroundColor: '#fff', boxShadow: '0 8px 24px -4px rgba(0,0,0,0.5)' }, pop]}>
      <Avatar url={who.photo} name={who.name} size={size - 6} />
    </Animated.View>
  );
}

/**
 * Eşleşen iki kişi, seçtikleri semtlerin ya da şehirlerin merkezinde. Aralarına kırmızı bir çizgi çekilir.
 * Harita bütün ekranı kaplar; alttaki `foot` kadar yer yazılara kalır ve harita orada zemine karışır.
 */
export function MeetMap({ width, height: full, foot, top, tone, me, other }: { width: number; height: number; foot: number; top: number; tone: Tone; me: Who; other: Who }) {
  const height = full - foot;
  const melt = `melt${useId().replace(/\W/g, '')}`;
  const { scheme } = useAppearance();
  const c = palette[scheme];
  const size = Math.round(Math.min(112, height * 0.22));
  const places = [me, other].map((w) => DISTRICTS.find((d) => d.id === w.district)!);
  const [from, to] = places.map((p) => flat(p.lat, p.lng)) as [Point, Point];
  const same = me.district === other.district;

  // İkisi de adlarıyla birlikte ekrana sığacak kadar yakınlaşır.
  const half = size / 2;
  const room = { w: width - size - 40, h: height - top - size - 124 };
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const scale = Math.min(CLOSEST[drawnClose(center) ? 0 : 1], room.w / Math.max(0.01, Math.abs(from.x - to.x)), room.h / Math.max(0.01, Math.abs(from.y - to.y)));
  const mid = { x: width / 2, y: top + (height - top) / 2 - 14 };
  const put = (p: Point) => ({ x: mid.x + (p.x - center.x) * scale, y: mid.y + (p.y - center.y) * scale });
  const [a, b] = same ? [{ x: mid.x - size * 0.42, y: mid.y }, { x: mid.x + size * 0.42, y: mid.y }] as const : [put(from), put(to)] as const;

  const close = scale > 0.9;
  const world = scale < 0.25;

  // Çizgi kısa kenara doğru hafifçe bükülür.
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const bend = Math.min(60, length * 0.24);
  const curve = { x: (a.x + b.x) / 2 + ((b.y - a.y) / (length || 1)) * bend, y: (a.y + b.y) / 2 - ((b.x - a.x) / (length || 1)) * bend };
  // Kalp çizginin tam ortasında durur.
  const middle = same ? mid : { x: (a.x + b.x + 2 * curve.x) / 4, y: (a.y + b.y + 2 * curve.y) / 4 };
  const dash = length * 1.2 + 20;

  const mine = useSharedValue(0);
  const drawn = useSharedValue(0);
  const theirs = useSharedValue(0);
  const heart = useSharedValue(0);
  useEffect(() => {
    const spring = { damping: 18, stiffness: 190 };
    mine.set(withDelay(180, withSpring(1, spring)));
    drawn.set(withDelay(480, withTiming(1, { duration: 520, easing: Easing.inOut(Easing.cubic) })));
    theirs.set(withDelay(same ? 420 : 880, withSpring(1, spring)));
    heart.set(withDelay(same ? 700 : 1120, withSpring(1, { damping: 13, stiffness: 210 })));
  }, [mine, drawn, theirs, heart, same]);
  const beat = useAnimatedStyle(() => ({ transform: [{ scale: heart.get() }] }));
  const way = useAnimatedProps(() => ({ strokeDashoffset: dash * (1 - drawn.get()) }));

  const labels = same
    ? [{ text: places[0]!.label, x: mid.x, y: mid.y + half + 24 }]
    : [a, b].map((p, i) => {
      const above = p.y < (i ? a : b).y;
      const text = placeName(places[i]!.id, kmBetween(me.district, other.district));
      const edge = text.length * 4.6 + 10;
      return { text, x: Math.max(edge, Math.min(width - edge, p.x)), y: above ? p.y - half - 11 : p.y + half + 23 };
    });
  return (
    <View style={{ width, height: full, overflow: 'hidden', backgroundColor: c.land }}>
      <Svg width={width} height={full} style={StyleSheet.absoluteFill}>
        <Rect width={width} height={full} fill={c.water} />
        <G transform={`translate(${mid.x - center.x * scale} ${mid.y - center.y * scale}) scale(${scale})`}>
          {close ? <Ground view={[center.x - mid.x / scale, center.y - mid.y / scale, center.x + (width - mid.x) / scale, center.y + (full - mid.y) / scale]} near={scale > 7} small={scale > 8} scale={scale} c={c} /> : <Far world={world} scale={scale} c={c} />}
        </G>
        {!same && <Way animatedProps={way} d={`M${a.x} ${a.y}Q${curve.x} ${curve.y} ${b.x} ${b.y}`} fill="none" stroke="#FF3D55" strokeWidth={4} strokeLinecap="round" strokeDasharray={[dash, dash]} />}
        <Defs>
          <LinearGradient id={melt} x1="0" y1="0" x2="0" y2="1">
            {MELT.map(([at, a]) => <Stop key={at} offset={at} stopColor={tone.ground} stopOpacity={a} />)}
          </LinearGradient>
        </Defs>
        <Rect y={height - MELT_HEIGHT + 60} width={width} height={MELT_HEIGHT} fill={`url(#${melt})`} />
        <Rect y={height + 59} width={width} height={Math.max(0, foot - 59)} fill={tone.ground} />
        {labels.map((l) => {
          const text = { x: l.x, y: l.y, textAnchor: 'middle', fontFamily: font.bold, fontSize: 16 } as const;
          return <G key={l.text}><SvgText {...text} fill="none" stroke={c.halo} strokeWidth={4.5} strokeLinejoin="round">{l.text}</SvgText><SvgText {...text} fill={tone.ink}>{l.text}</SvgText></G>;
        })}
      </Svg>
      <Pin at={a} size={size} who={me} show={mine} />
      <Pin at={b} size={size} who={other} show={theirs} />
      <Animated.View style={[styles.heart, { left: middle.x - 19, top: middle.y - 19 }, beat]}><RedHeart size={22} /></Animated.View>
      {/* Veri lisansı kaynağın yazılmasını ister. */}
      <Txt v="tiny" c={tone.muted} style={{ position: 'absolute', right: 14, top: height - 24, fontSize: 10, lineHeight: 13 }}>© OpenStreetMap</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  heart: { position: 'absolute', width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', boxShadow: '0 4px 12px rgba(0,0,0,0.35)' },
});
