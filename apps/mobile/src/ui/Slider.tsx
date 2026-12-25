import { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useGlass } from '@/lib/appearance';
import { Glass } from './Glass';
import { haptic } from './haptics';
import { alpha, color, relief, themed } from './theme';

const SIZE = 32;

/** Bir ya da iki tutamaklı kaydırıcı. İki tutamak aradaki dilimi seçer. */
export function Slider({ label, value, min, max, step = 1, gap = 0, format = String, onChange }: {
  /** Her tutamağın ekran okuyucudaki adı. */ label: string[]; value: number[]; min: number; max: number; step?: number;
  /** İki tutamak arasında kalacak en az fark. */ gap?: number; format?: (n: number) => string; onChange: (value: number[]) => void;
}) {
  const cam = useGlass();
  const [width, setWidth] = useState(0);
  const start = useRef(0);
  const run = Math.max(1, width - SIZE);
  const x = (n: number) => ((n - min) / (max - min)) * run;
  const set = (i: number, next: number) => {
    const low = i === 0 ? min : value[0]! + gap;
    const high = i === value.length - 1 ? max : value[1]! - gap;
    const n = Math.max(low, Math.min(high, Math.round((next - min) / step) * step + min));
    if (n === value[i]) return;
    haptic.select();
    onChange(value.map((v, k) => (k === i ? n : v)));
  };
  const from = value.length > 1 ? x(value[0]!) + SIZE / 2 : 0;
  const to = x(value.at(-1)!) + SIZE / 2;
  return (
    <View style={styles.box} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.track} />
      <View style={[styles.fill, { left: from, width: Math.max(0, to - from) }]} />
      {width > 0 && value.map((n, i) => {
        const pan = Gesture.Pan().runOnJS(true).hitSlop(8).activeOffsetX([-3, 3]).failOffsetY([-14, 14])
          .onBegin(() => { start.current = n; })
          .onUpdate((e) => set(i, start.current + (e.translationX / run) * (max - min)));
        const keys = Platform.OS === 'web' ? {
          onKeyDown: (e: { key: string; preventDefault: () => void }) => {
            const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[e.key];
            if (by) { e.preventDefault(); set(i, n + by); }
          },
        } as object : {};
        return (
          <GestureDetector key={label[i]} gesture={pan}>
            <View
              accessible role="slider" tabIndex={0} accessibilityLabel={label[i]}
              aria-valuemin={min} aria-valuemax={max} aria-valuenow={n} aria-valuetext={format(n)}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => set(i, n + (e.nativeEvent.actionName === 'increment' ? step : -step))}
              style={[styles.thumb, { left: x(n) }, cam && { backgroundColor: 'transparent', boxShadow: 'none' }]}
              {...keys}
            >
              {cam && <Glass radius={SIZE / 2} tint={alpha(color.card, 0.45)} />}
              <View style={styles.dot} />
            </View>
          </GestureDetector>
        );
      })}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  box: { height: 44, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, backgroundColor: color.ground, boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.3)' },
  fill: { position: 'absolute', height: 8, borderRadius: 4, backgroundColor: color.accent },
  thumb: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center', ...relief },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.accent },
}));
