import { router } from 'expo-router';
import { LogOut, Mic, MicOff } from '@/ui/icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRoom } from '@/lib/room';
import { useMe } from '@/lib/session';
import { IconButton } from '@/ui/Button';
import { Avatar } from '@/ui/Photo';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** Masadayken başka sekmeye geçince altta kalan şerit. */
export function RoomBar() {
  const { room, voice, speaking, mics, setMic, leave, micBusy } = useRoom();
  const me = useMe();
  if (!room) return null;
  const micOn = mics.includes(me.id);
  const talker = room.seats.find((s) => s.userId !== me.id && speaking[s.userId]) ?? null;
  const shown = talker ?? room.seats.find((s) => s.userId !== me.id) ?? room.seats[0];
  const muted = room.seats.find((s) => s.userId === me.id)?.muted;
  const line = voice === 'failed' ? 'Ses bağlantısı koptu' : room.requests.length ? `${room.requests.length} kişi girmek istiyor` : talker ? `${talker.name} konuşuyor` : `${room.seats.length} kişi masada`;
  return (
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${room.title} odasına dön`} onPress={() => router.push(`/oda/${room.id}`)} style={styles.main}>
        {shown && <Avatar url={shown.photo} name={shown.name} size={40} border={talker ? color.pistachio : color.nightLine} />}
        <View style={{ flex: 1 }}>
          <Txt v="label" c="#fff" numberOfLines={1} style={{ fontSize: 15, lineHeight: 19 }}>{room.title}</Txt>
          <Txt v="small" c={talker || room.requests.length ? color.pistachio : color.nightMuted} numberOfLines={1}>{line}</Txt>
        </View>
      </Pressable>
      {!muted && voice === 'connected' && (
        <IconButton icon={micOn ? Mic : MicOff} label={micOn ? 'Mikrofonu kapat' : 'Mikrofonu aç'} tint={micOn ? color.ink : '#fff'} ground={micOn ? color.pistachio : color.nightRaised} onPress={() => { if (!micBusy) void setMic(!micOn); }} />
      )}
      <IconButton icon={LogOut} label="Masadan kalk" tint="#fff" ground={color.nightRaised} onPress={() => void leave()} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: color.night, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 44 },
});
