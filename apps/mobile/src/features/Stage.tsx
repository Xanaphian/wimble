import type { Seat } from '@wimble/shared';
import { Crown, MicOff, SwitchCamera } from '@/ui/icons';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import type { Cam } from '@/lib/voice';
import { IconButton, glass } from '@/ui/Button';
import { CamView } from '@/ui/CamView';
import { Avatar } from '@/ui/Photo';
import { color, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const GAP = 8;

/**
 * Kareler hep dik kalsın diye en çok iki sıraya bölünür; yatık karede yüz kesilir.
 * Üç kişide ilki solda boydan boya, öteki ikisi sağda üst üstedir.
 */
function groups(people: Seat[]): { across: boolean; list: Seat[][] } {
  const n = people.length;
  if (n === 3) return { across: true, list: [people.slice(0, 1), people.slice(1)] };
  if (n < 3) return { across: false, list: [people] };
  return { across: false, list: [people.slice(0, Math.floor(n / 2)), people.slice(Math.floor(n / 2))] };
}

/** Birileri kamerasını açınca masanın yerini görüntüler alır; kamerası kapalı olanlar altta sıralanır. */
export function Stage({ seats, cams, myId, speaking, mics, width, height, onSeat, onFlip }: {
  seats: Seat[]; cams: Record<string, Cam>; myId: string; speaking: Record<string, number>; mics: string[];
  width: number; height: number; onSeat: (seat: Seat) => void; onFlip: () => void;
}) {
  const seen = seats.filter((s) => cams[s.userId]);
  const rest = seats.filter((s) => !cams[s.userId]);
  const { across, list } = groups(seen);
  const stage = height - (rest.length ? 84 : 0);
  const nameOf = (s: Seat) => (s.userId === myId ? 'Sen' : s.name);
  return (
    <View style={{ width, height, alignSelf: 'center', gap: 10, marginTop: 6 }}>
      <View style={{ height: stage, gap: GAP, flexDirection: across ? 'row' : 'column' }}>
        {list.map((group, i) => (
          <View key={i} style={{ flex: 1, gap: GAP, flexDirection: across ? 'column' : 'row' }}>
            {group.map((s) => {
              const talking = !!speaking[s.userId];
              return (
                <Animated.View key={s.userId} entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} layout={LinearTransition.duration(220)} style={styles.tile}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${nameOf(s)}, kamerası açık${talking ? ', konuşuyor' : ''}`} onPress={() => onSeat(s)} style={StyleSheet.absoluteFill}>
                    <CamView cam={cams[s.userId]!} />
                    <View style={styles.name}>
                      {s.isOwner && <Crown size={13} color="#fff" fill="#fff" />}
                      <Txt v="small" c="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>{nameOf(s)}</Txt>
                      {!mics.includes(s.userId) && <MicOff size={14} color="#fff" strokeWidth={2.5} />}
                    </View>
                    <View pointerEvents="none" style={[styles.edge, { borderColor: talking ? color.accent : 'transparent' }]} />
                  </Pressable>
                  {s.userId === myId && Platform.OS !== 'web' && (
                    <View style={styles.flip}><IconButton icon={SwitchCamera} label="Ön ve arka kamera arasında geç" tint="#fff" ground={glass} onPress={onFlip} /></View>
                  )}
                </Animated.View>
              );
            })}
          </View>
        ))}
      </View>
      {rest.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rest}>
          {rest.map((s) => {
            const talking = !!speaking[s.userId];
            return (
              <Pressable key={s.userId} accessibilityRole="button" accessibilityLabel={`${nameOf(s)}, kamerası kapalı${talking ? ', konuşuyor' : ''}`} onPress={() => onSeat(s)} style={{ alignItems: 'center', width: 58 }}>
                <Avatar url={s.photo} name={s.name} size={50} border={talking ? color.accent : color.line} />
                {!mics.includes(s.userId) && <View style={styles.mute}><MicOff size={11} color={color.ink} strokeWidth={2.6} /></View>}
                <Txt v="tiny" c={talking ? color.accent : color.ink} numberOfLines={1} style={{ marginTop: 3 }}>{nameOf(s)}</Txt>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  tile: { flex: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: color.raised },
  edge: { position: 'absolute', inset: 0, borderRadius: 22, borderWidth: 3 },
  name: { position: 'absolute', left: 10, bottom: 10, maxWidth: '85%', height: 28, borderRadius: 14, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(12,14,18,0.6)' },
  flip: { position: 'absolute', right: 8, top: 8 },
  rest: { flexGrow: 1, justifyContent: 'center', gap: 8 },
  mute: { position: 'absolute', right: 1, top: 32, width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: color.ground, backgroundColor: color.line, alignItems: 'center', justifyContent: 'center' },
}));
