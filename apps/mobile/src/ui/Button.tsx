import type { LucideIcon } from '@/ui/icons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { haptic } from './haptics';
import { color, radius } from './theme';
import { Txt } from './Txt';

const kinds = {
  primary: { face: color.cherry, edge: color.cherryEdge, text: '#fff' },
  live: { face: color.pistachio, edge: color.pistachioEdge, text: color.ink },
  light: { face: '#fff', edge: '#E8CBD5', text: color.ink },
  gold: { face: color.gold, edge: color.goldEdge, text: color.ink },
  night: { face: color.nightRaised, edge: '#1B0510', text: '#fff' },
} as const;
export type ButtonKind = keyof typeof kinds;

const DEPTH = 5;

/**
 * Düğmenin altında koyu bir kenar durur; basınca yüzey kenarın üstüne iner,
 * bırakınca yaylanıp kalkar. Bütün ana düğmeler aynı hareketi paylaşır.
 */
function Pressed({ kind, round, disabled, onPress, label, selected, children, style, height }: {
  kind: ButtonKind; round: number; disabled?: boolean; onPress: () => void; label: string; selected?: boolean;
  children: ReactNode; style?: StyleProp<ViewStyle>; height: number;
}) {
  const down = useSharedValue(0);
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: down.get() * (DEPTH - 1) }] }));
  const look = kinds[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected }}
      disabled={disabled}
      hitSlop={4}
      onPressIn={() => {
        haptic.press();
        down.set(withTiming(1, { duration: 60 }));
      }}
      onPressOut={() => down.set(withSpring(0, { damping: 12, stiffness: 420, mass: 0.6 }))}
      onPress={onPress}
      style={[{ height: height + DEPTH, opacity: disabled ? 0.45 : 1 }, style]}
    >
      <View style={[StyleSheet.absoluteFill, { top: DEPTH, backgroundColor: look.edge, borderRadius: round }]} />
      <Animated.View style={[styles.face, { height, backgroundColor: look.face, borderRadius: round }, face]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({ title, onPress, kind = 'primary', icon: Icon, disabled, busy, style, compact, mark }: {
  title: string; onPress: () => void; kind?: ButtonKind; icon?: LucideIcon; disabled?: boolean; busy?: boolean;
  style?: StyleProp<ViewStyle>; compact?: boolean; mark?: ReactNode;
}) {
  const { text } = kinds[kind];
  return (
    <Pressed kind={kind} round={compact ? 15 : radius.m} height={compact ? 44 : 56} onPress={onPress} label={title} disabled={disabled || busy} style={style}>
      {busy ? <ActivityIndicator color={text} /> : (
        <View style={[styles.row, compact && { paddingHorizontal: 16 }]}>
          {mark}
          {Icon && <Icon size={compact ? 18 : 21} color={text} strokeWidth={2.4} />}
          <Txt v="label" c={text} numberOfLines={1} style={compact && { fontSize: 15 }}>{title}</Txt>
        </View>
      )}
    </Pressed>
  );
}

export function RoundButton({ icon: Icon, label, onPress, kind = 'light', size = 60, tint, filled, disabled, selected }: {
  icon: LucideIcon; label: string; onPress: () => void; kind?: ButtonKind; size?: number; tint?: string; filled?: boolean;
  disabled?: boolean; selected?: boolean;
}) {
  const c = tint ?? kinds[kind].text;
  return (
    <Pressed kind={kind} round={size / 2} height={size} onPress={onPress} label={label} disabled={disabled} selected={selected} style={{ width: size }}>
      <Icon size={size * 0.44} color={c} fill={filled ? c : 'none'} strokeWidth={2.6} />
    </Pressed>
  );
}

/** Kenarsız, sessiz düğme: geri, kapat, menü. */
export function IconButton({ icon: Icon, label, onPress, tint = color.ink, ground, badge }: {
  icon: LucideIcon; label: string; onPress: () => void; tint?: string; ground?: string; badge?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.icon, { backgroundColor: ground ?? 'transparent', transform: [{ scale: pressed ? 0.9 : 1 }] }]}
    >
      <Icon size={23} color={tint} strokeWidth={2.3} />
      {!!badge && <View style={styles.badge}><Txt v="tiny" c={color.ink}>{badge}</Txt></View>}
    </Pressable>
  );
}

export function TextButton({ title, onPress, tint = color.cherry, disabled }: { title: string; onPress: () => void; tint?: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button" disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.text, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}
    >
      <Txt v="label" c={tint} style={{ fontSize: 16 }}>{title}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 22 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 1, right: 0, minWidth: 19, height: 19, paddingHorizontal: 5, borderRadius: 10, backgroundColor: color.pistachio, alignItems: 'center', justifyContent: 'center' },
  text: { minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
});
