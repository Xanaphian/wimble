import { createContext, useContext, useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { color, type Tone } from './theme';

/** Sürüklerken sıradaki kişinin tonuna geçiş. `owner` başkasına aitse çekme değeri eskidir, sayılmaz. */
export type Blend = { id: string; to: Tone; owner: SharedValue<string>; drag: SharedValue<number> };

const Context = createContext<{ tone: Tone; blend?: Blend } | null>(null);
/** İçindeki düğmeler ve kartlar bu tonu kullanır. */
export const ToneProvider = ({ tone, blend, children }: { tone: Tone; blend?: Blend; children: ReactNode }) => <Context.Provider value={{ tone, blend }}>{children}</Context.Provider>;
export const useTone = (): Tone => useContext(Context)?.tone ?? color;

/** Tonun bir rengini zemine boyar; kart sürüklenirken renk parmakla birlikte değişir. */
export function useToneFill(pick: (tone: Tone) => string) {
  const context = useContext(Context);
  const from = pick(context?.tone ?? color);
  const blend = context?.blend;
  const to = blend ? pick(blend.to) : from;
  const id = blend?.id;
  const owner = blend?.owner;
  const drag = blend?.drag;
  return useAnimatedStyle(() => {
    const p = owner && drag && owner.get() === id ? Math.min(1, Math.abs(drag.get())) : 0;
    return { backgroundColor: p === 0 ? from : interpolateColor(p, [0, 1], [from, to]) };
  }, [from, to, id, owner, drag]);
}

/** Geçişin opaklıkları: iki ucu da yumuşak, böylece ne başladığı ne bittiği yer çizgi gibi görünür. */
const MELT = Array.from({ length: 9 }, (_, i) => ({ at: i / 8, opacity: 1 - (i / 8) ** 2 * (3 - i / 4) }));

/**
 * Fotoğrafı alt kısma bağlayan kavis. Panel `depth` kadar yükselen bir yaydır; yayın dışına doğru
 * `fade` kadar mesafede aynı eğriyi izleyerek fotoğrafın içinde erir.
 */
export function Curve({ width, height, depth, fade, tone, style }: { width: number; height: number; depth: number; fade: number; tone: Tone; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/\W/g, '');
  const edge = fade + depth;
  const r = (width * width / 4 + depth * depth) / (2 * depth);
  const outer = r + fade;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={[{ position: 'absolute', left: 0, bottom: 0 }, style]} pointerEvents="none">
      <Defs>
        <RadialGradient id={`f${id}`} gradientUnits="userSpaceOnUse" cx={width / 2} cy={outer} fx={width / 2} fy={outer} r={outer}>
          {MELT.map((m) => <Stop key={m.at} offset={(r + m.at * fade) / outer} stopColor={tone.card} stopOpacity={m.opacity} />)}
        </RadialGradient>
        <LinearGradient id={`p${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tone.card} />
          <Stop offset="1" stopColor={tone.ground} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={Math.min(height, edge + 1)} fill={`url(#f${id})`} />
      <Path d={`M0 ${edge} A${r} ${r} 0 0 1 ${width} ${edge} V${height} H0 Z`} fill={`url(#p${id})`} />
    </Svg>
  );
}

/** Yuvarlak bir düğmenin çevresinde fotoğrafa karışan hale. `size` halenin, `inner` düğmenin çapı. */
export function Halo({ size, inner, tone }: { size: number; inner: number; tone: Tone }) {
  const id = useId().replace(/\W/g, '');
  const from = inner / size;
  return (
    <Svg width={size} height={size} style={{ position: 'absolute', left: (inner - size) / 2, top: (inner - size) / 2 }} pointerEvents="none">
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" fx="50%" fy="50%" r="50%">
          {MELT.map((m) => <Stop key={m.at} offset={from + m.at * (1 - from)} stopColor={tone.card} stopOpacity={m.opacity} />)}
        </RadialGradient>
      </Defs>
      <Rect width={size} height={size} fill={`url(#${id})`} />
    </Svg>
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
