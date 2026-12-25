import type { Seat } from '@wimble/shared';
import { Crown, Heart, MicOff, Plus } from '@/ui/icons';
import { useEffect, useId, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn, ZoomOut } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Avatar } from '@/ui/Photo';
import { alpha, color, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** i. sandalyenin merkezi. 0. sandalye altta, yani sana en yakın yerde. */
function chair(i: number, count: number, size: number, ring: number) {
  const angle = Math.PI / 2 + (i / count) * 2 * Math.PI;
  return { x: size / 2 + ring * Math.cos(angle), y: size / 2 + ring * Math.sin(angle) };
}

/** Oda kartındaki küçük masa: kim oturuyor, kaç sandalye boş, bir bakışta. */
export function MiniTable({ seats, capacity, size = 104 }: { seats: Seat[]; capacity: number; size?: number }) {
  const seat = size * 0.27;
  const ring = (size - seat) / 2;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={`${capacity} sandalyeden ${seats.length} dolu`}>
      <View style={[styles.disc, { inset: seat * 1.02, borderRadius: size, backgroundColor: color.accent }]}>
        <Txt v="label" c={color.onAccent} style={{ fontSize: 15, lineHeight: 18 }}>{seats.length}/{capacity}</Txt>
      </View>
      {Array.from({ length: capacity }, (_, i) => {
        const { x, y } = chair(i, capacity, size, ring);
        const person = seats[i];
        const place = { position: 'absolute' as const, left: x - seat / 2, top: y - seat / 2 };
        return person
          ? <View key={i} style={place}><Avatar url={person.photo} name={person.name} size={seat} /></View>
          : <View key={i} style={[place, styles.emptyMini, { width: seat, height: seat, borderRadius: seat }]} />;
      })}
    </View>
  );
}

function Chair({ person, level, micOn, liked, isMe, size, onPress }: {
  person: Seat; level: number; micOn: boolean; liked: boolean; isMe: boolean; size: number; onPress: () => void;
}) {
  const loud = useSharedValue(0);
  useEffect(() => loud.set(withTiming(level > 0 ? 0.45 + Math.min(1, level * 1.6) * 0.55 : 0, { duration: 180 })), [level, loud]);
  const halo = useAnimatedStyle(() => ({ opacity: loud.get() * 0.9, transform: [{ scale: 0.92 + loud.get() * 0.36 }] }));
  const talking = level > 0;
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button"
      accessibilityLabel={[person.name, person.age, isMe && 'sen', person.isOwner && 'oda sahibi', talking ? 'konuşuyor' : !micOn && 'mikrofonu kapalı', liked && 'beğendin'].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ alignItems: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}
    >
      <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: color.accent }, halo]} />
      <Avatar url={person.photo} name={person.name} size={size} border={talking ? color.accent : color.line} />
      {person.isOwner && <View style={[styles.tag, { left: -3, top: -3, backgroundColor: color.accent }]}><Crown size={12} color={color.onAccent} fill={color.onAccent} /></View>}
      {liked && <View style={[styles.tag, { right: -3, top: -3, backgroundColor: color.heart }]}><Heart size={12} color="#fff" fill="#fff" /></View>}
      {!micOn && <View style={[styles.tag, { right: -3, top: size - 21, backgroundColor: color.line }]}><MicOff size={12} color={color.ink} strokeWidth={2.6} /></View>}
      <Txt v="tiny" c={talking ? color.accent : color.ink} numberOfLines={1} style={{ marginTop: 5, maxWidth: size + 22 }}>{isMe ? 'Sen' : person.name}</Txt>
    </Pressable>
  );
}

/** Masanın kendisi. Biri konuşurken çevresine halkalar yayılır. */
function Disc({ size, live, style, children }: { size: number; live: boolean; style: ViewStyle; children: ReactNode }) {
  const wave = useSharedValue(0);
  const id = useId().replace(/\W/g, '');
  useEffect(() => {
    if (live) wave.set(withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1));
    else { cancelAnimation(wave); wave.set(withTiming(0, { duration: 200 })); }
  }, [live, wave]);
  const first = useAnimatedStyle(() => ({ opacity: wave.get() ? 0.5 * (1 - wave.get()) : 0, transform: [{ scale: 1 + wave.get() * 0.42 }] }));
  const second = useAnimatedStyle(() => { const w = (wave.get() + 0.5) % 1; return { opacity: wave.get() ? 0.5 * (1 - w) : 0, transform: [{ scale: 1 + w * 0.42 }] }; });
  const ringStyle = { position: 'absolute' as const, width: size, height: size, borderRadius: size, borderWidth: 2, borderColor: color.accent };
  return (
    <View style={[styles.disc, { width: size, height: size }, style]}>
      <Animated.View style={[ringStyle, first]} />
      <Animated.View style={[ringStyle, second]} />
      <View style={StyleSheet.absoluteFill}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id={id} cx="50%" cy="28%" r="75%">
              <Stop offset="0" stopColor={color.accent} stopOpacity={live ? 0.62 : 0.24} />
              <Stop offset="1" stopColor={color.accent} stopOpacity={live ? 0.2 : 0.07} />
            </RadialGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - 1.5} fill={color.card} fillOpacity={0.7} />
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - 1.5} fill={`url(#${id})`} stroke={color.accent} strokeOpacity={live ? 0.9 : 0.35} strokeWidth={1.5} />
        </Svg>
      </View>
      <View style={{ padding: 16, alignItems: 'center' }}>{children}</View>
    </View>
  );
}

export function Table({ seats, capacity, myId, speaking, mics, likedIds, size, status, onSeat, onEmptySeat }: {
  seats: Seat[]; capacity: number; myId: string; speaking: Record<string, number>; mics: string[]; likedIds: string[];
  size: number; status: string | null; onSeat: (seat: Seat) => void; onEmptySeat: () => void;
}) {
  const seat = Math.round(size * 0.185);
  const ring = (size - seat) / 2 - 8;
  const ordered = [...seats.filter((s) => s.userId === myId), ...seats.filter((s) => s.userId !== myId)];
  const talkers = seats.filter((s) => speaking[s.userId]).map((s) => (s.userId === myId ? 'Sen' : s.name));
  const live = !status && talkers.length > 0;
  return (
    <View style={{ width: size, height: size + 14, alignSelf: 'center' }}>
      <Disc size={size * 0.46} live={live} style={{ top: size * 0.27, left: size * 0.27 }}>
        <Txt v="label" center numberOfLines={3} style={{ fontSize: 18, lineHeight: 22 }}>
          {status ?? (live ? talkers.slice(0, 2).join(' ve ') : 'Masa sessiz')}
        </Txt>
        {!status && <Txt v="small" center c={live ? color.ink : color.muted}>{live ? 'konuşuyor' : 'Sözü sen aç'}</Txt>}
      </Disc>
      {Array.from({ length: capacity }, (_, i) => {
        const { x, y } = chair(i, capacity, size, ring);
        const person = ordered[i];
        return (
          <View key={person?.userId ?? `bos-${i}`} style={{ position: 'absolute', left: x - 50, top: y - seat / 2, width: 100, alignItems: 'center' }} pointerEvents="box-none">
            {person ? (
              <Animated.View entering={ZoomIn.springify().damping(14)} exiting={ZoomOut.duration(150)}>
                <Chair person={person} size={seat} isMe={person.userId === myId} level={speaking[person.userId] ?? 0}
                  micOn={mics.includes(person.userId)} liked={likedIds.includes(person.userId)} onPress={() => onSeat(person)} />
              </Animated.View>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Boş sandalye" onPress={onEmptySeat} style={[styles.empty, { width: seat, height: seat, borderRadius: seat }]}><Plus size={20} color={color.muted} strokeWidth={2.4} /></Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  disc: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(color.raised, 0.5), boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16)' },
  emptyMini: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: color.line },
  tag: { position: 'absolute', width: 23, height: 23, borderRadius: 12, borderWidth: 2, borderColor: color.ground, alignItems: 'center', justifyContent: 'center' },
}));
