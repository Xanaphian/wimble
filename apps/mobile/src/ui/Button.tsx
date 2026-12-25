import type { LucideIcon } from '@/ui/icons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useGlass } from '@/lib/appearance';
import { Glass } from './Glass';
import { haptic } from './haptics';
import { alpha, color, isLight, type Tone, themed } from './theme';
import { useTone, useToneFill } from './tone';
import { RedHeart } from './RedHeart';
import { Txt } from './Txt';

/** primary: ekrandaki asıl iş. live: ses ve odalar. quiet: geri kalan her şey. */
const look = {
  primary: (t: Tone) => ({ face: t.ink, text: t.onAccent }),
  live: (t: Tone) => ({ face: t.accent, text: t.onAccent }),
  quiet: (t: Tone) => ({ face: t.raised, text: t.ink }),
};
export type ButtonKind = keyof typeof look;

/** Bütün ana düğmeler basınca aynı biçimde içeri çöker, bırakınca yaylanır. */
function Pressed({ kind, clear, vivid, disabled, onPress, label, selected, children, style, height }: {
  kind: ButtonKind; /** Cam görünümde renksiz cam. */ clear: boolean; /** Camda da dolu renk. */ vivid?: boolean; disabled?: boolean; onPress: () => void; label: string; selected?: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; height: number;
}) {
  const down = useSharedValue(0);
  const cam = useGlass();
  const tone = useTone();
  const fill = useToneFill((t) => look[kind](t).face, cam);
  const press = useAnimatedStyle(() => ({ transform: [{ scale: 1 + down.get() * (cam ? 0.05 : -0.045) }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected }}
      disabled={disabled}
      hitSlop={4}
      onPressIn={() => {
        haptic.press();
        down.set(withTiming(1, { duration: 70 }));
      }}
      onPressOut={() => down.set(withSpring(0, { damping: 13, stiffness: 380, mass: 0.6 }))}
      onPress={onPress}
      style={[{ height, opacity: disabled ? 0.45 : 1 }, style]}
    >
      <Animated.View style={[styles.face, { height, borderRadius: height / 2 }, fill, press]}>{cam && <Glass radius={height / 2} tint={clear ? undefined : vivid ? alpha(tone.accent, 0.88) : tinted(tone)} />}{children}</Animated.View>
    </Pressable>
  );
}

export function Button({ title, onPress, kind = 'primary', icon: Icon, heart, disabled, busy, vivid, style, compact, height = compact ? 44 : 56, mark }: {
  title: string; onPress: () => void; kind?: ButtonKind; icon?: LucideIcon; /** Simge yerine kırmızı kalp. */ heart?: boolean; disabled?: boolean; busy?: boolean; vivid?: boolean;
  style?: StyleProp<ViewStyle>; compact?: boolean; height?: number; mark?: ReactNode;
}) {
  // Kalpli düğmenin rengi kalptedir, camı renksiz kalır.
  const clear = kind === 'quiet' || !!heart;
  const { text } = look[useGlass() && !vivid ? 'quiet' : kind](useTone());
  return (
    <Pressed kind={kind} clear={clear} vivid={vivid} height={height} onPress={onPress} label={title} disabled={disabled || busy} style={style}>
      {busy ? <ActivityIndicator color={text} /> : (
        <View style={[styles.row, compact && { paddingHorizontal: 18 }]}>
          {mark}
          {heart && <RedHeart size={27} />}
          {Icon && <Icon size={compact ? 18 : 21} color={text} strokeWidth={2.4} />}
          <Txt v="label" c={text} numberOfLines={1} style={compact ? { fontSize: 15 } : height > 60 && { fontSize: 19 }}>{title}</Txt>
        </View>
      )}
    </Pressed>
  );
}

export function RoundButton({ icon: Icon, label, onPress, kind = 'quiet', size = 60, filled, disabled, selected }: {
  icon: LucideIcon; label: string; onPress: () => void; kind?: ButtonKind; size?: number; filled?: boolean; disabled?: boolean; selected?: boolean;
}) {
  const { text } = look[useGlass() ? 'quiet' : kind](useTone());
  return (
    <Pressed kind={kind} clear={kind === 'quiet'} height={size} onPress={onPress} label={label} disabled={disabled} selected={selected} style={{ width: size }}>
      <Icon size={size * 0.42} color={text} fill={filled ? text : 'none'} strokeWidth={2.6} />
    </Pressed>
  );
}

/** Fotoğrafın üstünde duran düğme ve etiketlerin zemini. */
export const glass = 'rgba(12,14,18,0.56)';

/** Asıl düğmenin camı: vurgu renginden hafif boya. */
export const tinted = (tone: Tone) => alpha(tone.accent, isLight() ? 0.3 : 0.36);

/** Cam görünümde fotoğrafın üstünde duranlar; beyaz yazı açık fotoğrafta da okunsun diye hafif koyu. */
export const glassOverPhoto = 'rgba(12,14,18,0.34)';

/** Kenarsız, sessiz düğme: geri, kapat, menü. */
export function IconButton({ icon: Icon, label, onPress, tint = color.ink, ground, badge, active }: {
  icon: LucideIcon; label: string; onPress: () => void; tint?: string; ground?: string; badge?: number; /** Açık duran düğme, örneğin mikrofon. */ active?: boolean;
}) {
  const cam = useGlass();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.icon, { backgroundColor: cam ? 'transparent' : ground ?? 'transparent', transform: [{ scale: pressed ? 0.9 : 1 }] }]}
    >
      {cam && <Glass radius={22} tint={ground === glass ? glassOverPhoto : ground && tint !== '#fff' && active ? tinted(color) : undefined} />}
      <Icon size={23} color={cam && active ? color.ink : tint} strokeWidth={2.3} />
      {!!badge && <View style={styles.badge}><Txt v="tiny" c={color.onAccent}>{badge}</Txt></View>}
    </Pressable>
  );
}

export function TextButton({ title, onPress, tint = color.accent, disabled }: { title: string; onPress: () => void; tint?: string; disabled?: boolean }) {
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

const styles = themed(() => StyleSheet.create({
  face: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 22 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 1, right: 0, minWidth: 19, height: 19, paddingHorizontal: 5, borderRadius: 10, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
  text: { minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
}));
