import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useAppearance } from '@/lib/appearance';

const blobs = {
  dark: [['#4f6be0', 0.5], ['#8b46b8', 0.42], ['#1f8a9c', 0.42], ['#b0486f', 0.34]],
  light: [['#8fb0ff', 0.62], ['#efa9dc', 0.5], ['#8fdfe2', 0.55], ['#ffc49a', 0.5]],
} as const;
const places = [[4, 12, 62, 26], [100, 34, 58, 28], [0, 66, 60, 26], [92, 98, 70, 28]] as const;

/** Cam görünümde ekranların arkasındaki yumuşak renkler. Cam düz bir zeminde görünmez, arkasında renk ister. */
export function Ambient() {
  const { glass, scheme } = useAppearance();
  const id = useId().replace(/\W/g, '');
  if (!glass) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          {blobs[scheme].map(([c, o], i) => (
            <RadialGradient key={c} id={`${id}r${i}`}>
              <Stop offset="0" stopColor={c} stopOpacity={o} />
              <Stop offset="0.5" stopColor={c} stopOpacity={o * 0.45} />
              <Stop offset="1" stopColor={c} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {blobs[scheme].map(([c], i) => <Ellipse key={c} cx={places[i]![0]} cy={places[i]![1]} rx={places[i]![2]} ry={places[i]![3]} fill={`url(#${id}r${i})`} />)}
      </Svg>
    </View>
  );
}
