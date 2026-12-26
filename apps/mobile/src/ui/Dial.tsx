import { useId } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useGlass } from '@/lib/appearance';
import { Glass } from './Glass';
import { haptic } from './haptics';
import { ChevronUp, Mic } from './icons';
import { alpha, isLight } from './theme';
import { useTone } from './tone';

const SIZE = 88;
const FACE = 62;
const TICKS = 72;
/** Kadran çentikleri, tepeden saat yönünde. Çeyreklerde uzun, aralarda kısa. */
const ticks = Array.from({ length: TICKS }, (_, i) => {
  const a = (i / TICKS) * 2 * Math.PI;
  const inner = FACE / 2 + 2.6;
  const outer = inner + (i % 18 === 0 ? 7.4 : i % 6 === 0 ? 5.8 : 4.4);
  const at = (r: number) => `${(SIZE / 2 + r * Math.sin(a)).toFixed(2)} ${(SIZE / 2 - r * Math.cos(a)).toFixed(2)}`;
  return `M${at(inner)}L${at(outer)}`;
});

/** open: profili açar. busy: ses yükleniyor. */
export type DialMark = 'play' | 'pause' | 'stop' | 'record' | 'open' | 'busy';

/** Köşeleri yuvarlak, üstü daha parlak oynat, duraklat ve bitir işaretleri. */
function Mark({ mark, size, from, to }: { mark: 'play' | 'pause' | 'stop'; size: number; from: string; to: string }) {
  const id = `oynat${useId().replace(/\W/g, '')}`;
  const paint = `url(#${id})`;
  return (
    <Svg width={size} height={size} viewBox="0 0 30 30">
      <Defs><LinearGradient id={id} x1="0" y1="4" x2="0" y2="26" gradientUnits="userSpaceOnUse"><Stop offset="0.3" stopColor={from} /><Stop offset="1" stopColor={to} /></LinearGradient></Defs>
      {mark === 'pause' && <Path d="M10.5 7V23M19.5 7V23" stroke={paint} strokeWidth={5} strokeLinecap="round" />}
      {mark === 'play' && <Path d="M10 6.8V23.2L23.5 15Z" fill={paint} stroke={paint} strokeWidth={4.5} strokeLinejoin="round" />}
      {mark === 'stop' && <Rect x={6.5} y={6.5} width={17} height={17} rx={4.5} fill={paint} />}
    </Svg>
  );
}

/** Çentikli cam düğme: ses dinlerken de kaydederken de çentikler süreyle dolar. */
export function Dial({ mark, label, progress = 0, size = SIZE, disabled, onPress }: {
  mark: DialMark; label: string; /** 0 ile 1 arası. */ progress?: number; size?: number; disabled?: boolean; onPress: () => void;
}) {
  const tone = useTone();
  const cam = useGlass();
  const light = isLight();
  // Koyu temada renksiz cam. Açık temada düğmenin yarısı beyaz panelde durur, beyaz işaret okunsun diye yüzü boyanır.
  const face = light ? alpha(tone.accent, 0.82) : alpha(tone.accent, 0.14);
  const full = Math.round(Math.min(1, progress) * TICKS);
  const line = light ? tone.accent : '#FFFFFF';
  const inner = (size * FACE) / SIZE;
  const icon = (size * 28) / SIZE;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: mark === 'busy', disabled }} disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.ring, { width: size, height: size, borderRadius: size / 2, opacity: disabled ? 0.45 : 1, backgroundColor: cam ? 'transparent' : tone.card, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      {cam && <Glass radius={size / 2} />}
      <Svg width={size} height={size} viewBox={`0 0 ${SIZE} ${SIZE}`} style={StyleSheet.absoluteFill}>
        <Path d={ticks.slice(full).join('')} stroke={line} strokeOpacity={0.46} strokeWidth={1.3} strokeLinecap="round" />
        {full > 0 && <Path d={ticks.slice(0, full).join('')} stroke={line} strokeWidth={2} strokeLinecap="round" />}
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={(SIZE - 1.4) / 2} fill="none" stroke={line} strokeOpacity={cam ? 0 : 0.3} strokeWidth={1.4} />
      </Svg>
      <View style={[styles.ring, { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: cam ? 'transparent' : light ? tone.accent : tone.raised }]}>
        {cam && <Glass radius={inner / 2} tint={face} />}
        {mark === 'busy' ? <ActivityIndicator color="#FFFFFF" />
          : mark === 'open' ? <ChevronUp size={icon} color="#FFFFFF" strokeWidth={2.6} />
            : mark === 'record' ? <Mic size={icon} color="#FFFFFF" strokeWidth={2.4} />
              : <Mark mark={mark} size={(size * 30) / SIZE} from="#FFFFFF" to={light ? '#FFFFFF' : '#D5DAE3'} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ ring: { alignItems: 'center', justifyContent: 'center' } });
