import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** Yüzdeyi gösteren halka. */
export function Progress({ percent, size = 64 }: { percent: number; size?: number }) {
  const r = size / 2 - 4;
  const round = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={`Profilin yüzde ${percent} dolu`}>
      <View style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color.line} strokeOpacity={0.6} strokeWidth={6} />
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color.accent} strokeWidth={6} strokeLinecap="round" strokeDasharray={[(round * percent) / 100, round]} />
        </Svg>
      </View>
      <Txt v="label" style={{ fontSize: size * 0.25, lineHeight: size * 0.32 }}>%{percent}</Txt>
    </View>
  );
}
