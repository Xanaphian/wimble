import { createContext, useContext, useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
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

/**
 * Fotoğrafı alt kısma bağlayan kavis. `fade` kadar yukarıda gölge başlar, kavis `depth` kadar yükselir,
 * kalan yükseklik zemine doğru koyulaşan panel olur.
 */
export function Curve({ width, height, depth, fade, tone, style }: { width: number; height: number; depth: number; fade: number; tone: Tone; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/\W/g, '');
  const edge = fade + depth;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={[{ position: 'absolute', left: 0, bottom: 0 }, style]} pointerEvents="none">
      <Defs>
        <LinearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tone.card} stopOpacity={0} />
          <Stop offset="1" stopColor={tone.card} stopOpacity={0.62} />
        </LinearGradient>
        <LinearGradient id={`p${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tone.card} />
          <Stop offset="1" stopColor={tone.ground} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={Math.min(height, edge + 1)} fill={`url(#f${id})`} />
      <Path d={`M0 ${edge} Q${width / 2} ${edge - depth * 2} ${width} ${edge} V${height} H0 Z`} fill={`url(#p${id})`} />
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
