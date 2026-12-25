import { createContext, useContext, useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { canBlur, DomeBlur } from './Glass';
import { color, isLight, type Tone } from './theme';

/** Sürüklerken sıradaki kişinin tonuna geçiş. `owner` başkasına aitse çekme değeri eskidir, sayılmaz. */
export type Blend = { id: string; to: Tone; owner: SharedValue<string>; drag: SharedValue<number> };

const Context = createContext<{ tone: Tone; blend?: Blend } | null>(null);
/** İçindeki düğmeler ve kartlar bu tonu kullanır. */
export const ToneProvider = ({ tone, blend, children }: { tone: Tone; blend?: Blend; children: ReactNode }) => <Context.Provider value={{ tone, blend }}>{children}</Context.Provider>;
export const useTone = (): Tone => useContext(Context)?.tone ?? color;

/** Tonun bir rengini zemine boyar; kart sürüklenirken renk parmakla birlikte değişir. `clear` iken saydamdır: stil büsbütün kaldırılırsa son renk düğmede kalır. */
export function useToneFill(pick: (tone: Tone) => string, clear = false) {
  const context = useContext(Context);
  const from = pick(context?.tone ?? color);
  const blend = context?.blend;
  const to = blend ? pick(blend.to) : from;
  const id = blend?.id;
  const owner = blend?.owner;
  const drag = blend?.drag;
  return useAnimatedStyle(() => {
    if (clear) return { backgroundColor: 'rgba(0,0,0,0)' };
    const p = owner && drag && owner.get() === id ? Math.min(1, Math.abs(drag.get())) : 0;
    return { backgroundColor: p === 0 ? from : interpolateColor(p, [0, 1], [from, to]) };
  }, [from, to, id, owner, drag, clear]);
}

const SHADOW = Array.from({ length: 9 }, (_, i) => ({ at: i / 8, opacity: 0.62 * (1 - i / 8) ** 2 }));

/**
 * Alt kısmı fotoğrafın üstünde kabartma gibi duran kubbe: gölgesi `shadow` kadar uzağa düşer, tepesi ışık alır.
 * Kubbe `depth` kadar yükselir.
 */
export function Curve({ width, height, depth, shadow, tone, glass, style }: { width: number; height: number; depth: number; shadow: number; tone: Tone; /** Arkasındaki fotoğraf buğulu görünür. */ glass?: boolean; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/\W/g, '');
  const edge = shadow + depth;
  const r = (width * width / 4 + depth * depth) / (2 * depth);
  const outer = r + shadow;
  const line = `M0 ${edge} A${r} ${r} 0 0 1 ${width} ${edge}`;
  const dome = `${line} V${height} H0 Z`;
  const solid = !glass ? 1 : !canBlur ? 0.86 : isLight() ? 0.74 : 0.5;
  return (
    <>
    {glass && <DomeBlur top={shadow} r={r} width={width} height={height} />}
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={[{ position: 'absolute', left: 0, bottom: 0 }, style]} pointerEvents="none">
      <Defs>
        <RadialGradient id={`s${id}`} gradientUnits="userSpaceOnUse" cx={width / 2} cy={outer} fx={width / 2} fy={outer} r={outer}>
          {[{ at: -1 / shadow, opacity: glass ? 0 : SHADOW[0]!.opacity }, ...SHADOW].map((s) => <Stop key={s.at} offset={(r + s.at * shadow) / outer} stopColor={tone.shade} stopOpacity={s.opacity} />)}
        </RadialGradient>
        <LinearGradient id={`p${id}`} gradientUnits="userSpaceOnUse" x1="0" y1={edge} x2="0" y2={height}>
          <Stop offset="0" stopColor={tone.card} stopOpacity={solid} />
          <Stop offset="1" stopColor={tone.ground} stopOpacity={solid} />
        </LinearGradient>
        <LinearGradient id={`t${id}`} gradientUnits="userSpaceOnUse" x1="0" y1={shadow} x2="0" y2={shadow + depth * 1.36}>
          <Stop offset="0" stopColor={tone.rim} stopOpacity={glass ? 0.4 : 1} />
          <Stop offset="1" stopColor={tone.rim} stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id={`l${id}`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#fff" stopOpacity={0.03} />
          <Stop offset="0.5" stopColor="#fff" stopOpacity={0.6} />
          <Stop offset="1" stopColor="#fff" stopOpacity={0.03} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={Math.min(height, edge + 1)} fill={`url(#s${id})`} />
      <Path d={dome} fill={`url(#p${id})`} />
      <Path d={dome} fill={`url(#t${id})`} />
      <Path d={line} fill="none" stroke={`url(#l${id})`} strokeWidth={2} />
    </Svg>
    </>
  );
}

/** Fotoğrafın tepesindeki hafif gölge; saat ve pil açık renkli fotoğrafta da okunur. */
export function TopShade({ height }: { height: number }) {
  const id = useId().replace(/\W/g, '');
  return (
    <View style={[StyleSheet.absoluteFill, { bottom: undefined, height }]} pointerEvents="none">
      <Svg width="100%" height={height}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#06080c" stopOpacity={0.42} />
            <Stop offset="1" stopColor="#06080c" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Alttan yukarı doğru kaybolan zemin rengi. Bulunduğu kutunun dibine oturur. */
export function Fade({ height, color: tint }: { height: number; color: string }) {
  const id = useId().replace(/\W/g, '');
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height }} pointerEvents="none">
      <Svg width="100%" height={height}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={tint} stopOpacity={0} />
            <Stop offset="0.4" stopColor={tint} stopOpacity={0.42} />
            <Stop offset="0.75" stopColor={tint} stopOpacity={0.9} />
            <Stop offset="1" stopColor={tint} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Üstte duran saatin arkasında içerik yumuşakça kaybolur. */
export const TopFade = ({ height, color: tint }: { height: number; color: string }) => (
  <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height, transform: [{ rotate: '180deg' }] }} pointerEvents="none"><Fade height={height} color={tint} /></View>
);
