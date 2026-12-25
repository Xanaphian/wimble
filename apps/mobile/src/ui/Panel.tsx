import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useGlass } from '@/lib/appearance';
import { alpha, color, isLight, radius } from './theme';

/** Ayarları ve bilgileri toplayan yüzey. Cam görünümde arkadaki rengi geçirir. */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const cam = useGlass();
  const edge = isLight() ? 'inset 0 1px 0 rgba(255,255,255,0.9), 0 6px 22px rgba(40,50,90,0.07)' : 'inset 0 1px 0 rgba(255,255,255,0.13)';
  return <View style={[styles.panel, { backgroundColor: cam ? alpha(color.card, isLight() ? 0.62 : 0.55) : color.card, boxShadow: edge }, style]}>{children}</View>;
}

const styles = StyleSheet.create({ panel: { borderRadius: radius.l, padding: 18, gap: 14 } });
