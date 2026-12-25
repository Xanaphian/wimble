import type { Seat } from '@wimble/shared';
import { Crown, Heart, MicOff } from '@/ui/icons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { Avatar } from '@/ui/Photo';
import { color } from '@/ui/theme';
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
      <View style={[styles.disc, { inset: seat * 1.02, borderRadius: size, backgroundColor: color.pistachio }]}>
        <Txt v="label" style={{ fontSize: 15, lineHeight: 18 }}>{seats.length}/{capacity}</Txt>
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
      <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: color.pistachio }, halo]} />
      <Avatar url={person.photo} name={person.name} size={size} border={talking ? color.pistachio : color.nightLine} />
      {person.isOwner && <View style={[styles.tag, { left: -3, top: -3, backgroundColor: color.gold }]}><Crown size={12} color={color.ink} fill={color.ink} /></View>}
      {liked && <View style={[styles.tag, { right: -3, top: -3, backgroundColor: color.cherry }]}><Heart size={12} color="#fff" fill="#fff" /></View>}
      {!micOn && <View style={[styles.tag, { right: -3, top: size - 21, backgroundColor: color.nightLine }]}><MicOff size={12} color="#fff" strokeWidth={2.6} /></View>}
      <Txt v="tiny" c={talking ? color.pistachio : '#fff'} numberOfLines={1} style={{ marginTop: 5, maxWidth: size + 22 }}>{isMe ? 'Sen' : person.name}</Txt>
    </Pressable>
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
      <View style={[styles.disc, { top: size * 0.29, left: size * 0.285, width: size * 0.43, height: size * 0.43, borderRadius: size, backgroundColor: live ? color.pistachio : color.nightRaised, borderBottomWidth: 6, borderColor: live ? color.pistachioEdge : '#1B0510', padding: 14 }]}>
        <Txt v="label" center c={live ? color.ink : '#fff'} numberOfLines={3} style={{ fontSize: 16, lineHeight: 20 }}>
          {status ?? (live ? talkers.slice(0, 2).join(' ve ') : 'Masa sessiz')}
        </Txt>
        {!status && <Txt v="tiny" center c={live ? color.ink : color.nightMuted}>{live ? 'konuşuyor' : 'Sözü sen aç'}</Txt>}
      </View>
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
              <Pressable accessibilityRole="button" accessibilityLabel="Boş sandalye" onPress={onEmptySeat} style={[styles.empty, { width: seat, height: seat, borderRadius: seat }]} />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  empty: { borderWidth: 2, borderStyle: 'dashed', borderColor: color.nightLine },
  emptyMini: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CFA9B7' },
  tag: { position: 'absolute', width: 23, height: 23, borderRadius: 12, borderWidth: 2, borderColor: color.night, alignItems: 'center', justifyContent: 'center' },
});
