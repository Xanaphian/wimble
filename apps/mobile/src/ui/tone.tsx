import { createContext, useContext, useId, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { color, type Tone } from './theme';

const Context = createContext<Tone>(color);
/** İçindeki düğmeler ve kartlar bu tonu kullanır. */
export const ToneProvider = ({ tone, children }: { tone: Tone; children: ReactNode }) => <Context.Provider value={tone}>{children}</Context.Provider>;
export const useTone = () => useContext(Context);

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
