import type { Seat } from '@wimble/shared';
import { Crown, MicOff, SwitchCamera, Video } from '@/ui/icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { Cam } from '@/lib/voice';
import { IconButton, glass } from '@/ui/Button';
import { CamView } from '@/ui/CamView';
import { Photo } from '@/ui/Photo';
import { Fade } from '@/ui/tone';
import { RedHeart } from '@/ui/RedHeart';
import { Txt } from '@/ui/Txt';

const slow = { duration: 420, easing: Easing.inOut(Easing.cubic) };

/** Kareler dik kalsın diye kişiler sütunlara bölünür; fazlalık sağdaki sütunlara kalır. */
function columnsOf(people: Seat[], oneRow: boolean): Seat[][] {
  const count = oneRow ? people.length : people.length === 1 ? 1 : people.length < 7 ? 2 : 3;
  const base = Math.floor(people.length / count);
  const extra = people.length % count;
  let at = 0;
  return Array.from({ length: count }, (_, i) => {
    const size = base + (i >= count - extra ? 1 : 0);
    return people.slice(at, (at += size));
  });
}

/** Sözü alan kişi. Kısa bir "hı hı" duvarı oynatmaz, kısa bir nefes de sözü düşürmez. */
function useLead(speaking: Record<string, number>): string | null {
  const loudest = Object.entries(speaking).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const [lead, setLead] = useState<string | null>(null);
  const current = useRef(lead);
  current.current = lead;
  useEffect(() => {
    if (loudest === current.current) return;
    const timer = setTimeout(() => setLead(loudest), loudest ? 700 : 1800);
    return () => clearTimeout(timer);
  }, [loudest]);
  return lead;
}

function Tile({ seat, cam, isMe, micOn, liked, state, small, onPress, onFlip }: {
  seat: Seat; cam?: Cam; isMe: boolean; micOn: boolean; liked: boolean; state: 'lead' | 'quiet' | 'even'; small: boolean; onPress: () => void; onFlip: () => void;
}) {
  const grow = useSharedValue(state === 'lead' ? 1 : 0);
  const dim = useSharedValue(state === 'quiet' ? 1 : 0);
  useEffect(() => {
    grow.set(withTiming(state === 'lead' ? 1 : 0, slow));
    dim.set(withTiming(state === 'quiet' ? 1 : 0, slow));
  }, [state, grow, dim]);
  const size = useAnimatedStyle(() => ({ flexGrow: 1 + grow.get() * 0.7 }));
  const shade = useAnimatedStyle(() => ({ opacity: dim.get() * 0.42 }));
  const name = isMe ? 'Sen' : seat.name;
  return (
    <Animated.View entering={FadeIn.duration(250)} style={[styles.tile, size]}>
      <Pressable
        accessibilityRole="button" onPress={onPress} style={StyleSheet.absoluteFill}
        accessibilityLabel={[name, seat.isOwner && 'oda sahibi', state === 'lead' && 'konuşuyor', !micOn && 'mikrofonu kapalı', cam && 'kamerası açık', liked && 'beğendin'].filter(Boolean).join(', ')}
      >
        {cam ? <CamView cam={cam} /> : <Photo low url={seat.photo} name={seat.name} style={StyleSheet.absoluteFill} />}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, shade]} />
        <View pointerEvents="none" style={styles.scrim}><Fade height={72} color="#000000" /></View>
        <View pointerEvents="none" style={[styles.name, small && { left: 8, bottom: 6 }]}>
          <Txt v="label" c="#fff" numberOfLines={1} style={[{ flexShrink: 1 }, small && { fontSize: 13, lineHeight: 17 }]}>{name}</Txt>
          {!small && seat.isOwner && <Crown size={14} color="#fff" strokeWidth={2.4} />}
          {!small && liked && <RedHeart size={16} />}
          {!small && cam && <Video size={15} color="#fff" strokeWidth={2.4} />}
          {!small && !micOn && <MicOff size={14} color="#fff" strokeWidth={2.4} />}
        </View>
      </Pressable>
      {isMe && cam && !small && Platform.OS !== 'web' && (
        <View style={styles.flip}><IconButton icon={SwitchCamera} label="Ön ve arka kamera arasında geç" tint="#fff" ground={glass} onPress={onFlip} /></View>
      )}
    </Animated.View>
  );
}

function Column({ wide, children }: { wide: boolean; children: ReactNode }) {
  const grow = useSharedValue(wide ? 1 : 0);
  useEffect(() => grow.set(withTiming(wide ? 1 : 0, slow)), [wide, grow]);
  const style = useAnimatedStyle(() => ({ flexGrow: 1 + grow.get() * 0.22 }));
  return <Animated.View style={[styles.column, style]}>{children}</Animated.View>;
}

/** Odadakiler ekranın üstünü baştan başa kaplar. Söz kimdeyse yeri büyür, ötekiler kararır. */
export function Wall({ seats, cams, myId, speaking, mics, likedIds, height, oneRow, onSeat, onFlip }: {
  seats: Seat[]; cams: Record<string, Cam>; myId: string; speaking: Record<string, number>; mics: string[]; likedIds: string[];
  height: number; /** Klavye açıkken herkes tek sırada. */ oneRow: boolean; onSeat: (seat: Seat) => void; onFlip: () => void;
}) {
  const heard = useLead(speaking);
  const lead = seats.length > 1 && seats.some((s) => s.userId === heard) ? heard : null;
  const people = [...seats.filter((s) => s.userId !== myId), ...seats.filter((s) => s.userId === myId)];
  return (
    <View style={[styles.wall, { height }]}>
      {columnsOf(people, oneRow).map((column, i) => (
        <Column key={i} wide={column.some((s) => s.userId === lead)}>
          {column.map((s) => (
            <Tile key={s.userId} seat={s} cam={cams[s.userId]} isMe={s.userId === myId} micOn={mics.includes(s.userId)} liked={likedIds.includes(s.userId)} small={oneRow}
              state={!lead ? 'even' : s.userId === lead ? 'lead' : 'quiet'} onPress={() => onSeat(s)} onFlip={onFlip} />
          ))}
        </Column>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { flexDirection: 'row', gap: 2, backgroundColor: '#000', overflow: 'hidden' },
  column: { flexBasis: 0, flexShrink: 1, minWidth: 0, gap: 2 },
  tile: { flexBasis: 0, flexShrink: 1, minHeight: 0, overflow: 'hidden', backgroundColor: '#1b1f27' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 72, opacity: 0.62 },
  name: { position: 'absolute', left: 12, right: 10, bottom: 9, flexDirection: 'row', alignItems: 'center', gap: 6 },
  flip: { position: 'absolute', right: 8, bottom: 8 },
});
