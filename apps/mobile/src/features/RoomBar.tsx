import { router } from 'expo-router';
import { LogOut, Mic, MicOff, Video } from '@/ui/icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useGlass } from '@/lib/appearance';
import { roomName, useRoom } from '@/lib/room';
import { useMe } from '@/lib/session';
import { IconButton } from '@/ui/Button';
import { Glass } from '@/ui/Glass';
import { Avatar } from '@/ui/Photo';
import { alpha } from '@/ui/theme';
import { useTone } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

/** Masadayken başka sekmeye geçince altta kalan şerit. */
export function RoomBar() {
  const { room, voice, speaking, mics, setMic, leave, micBusy, cams, camBusy, setCam } = useRoom();
  const me = useMe();
  const tone = useTone();
  const cam = useGlass();
  if (!room) return null;
  const micOn = mics.includes(me.id);
  const talker = room.seats.find((s) => s.userId !== me.id && speaking[s.userId]) ?? null;
  const shown = talker ?? room.seats.find((s) => s.userId !== me.id) ?? room.seats[0];
  const muted = room.seats.find((s) => s.userId === me.id)?.muted;
  const line = voice === 'failed' ? 'Ses bağlantısı koptu' : room.requests.length ? `${room.requests.length} kişi girmek istiyor` : talker ? `${talker.name} konuşuyor` : room.pair ? (room.talk?.started ? 'İki kişilik masa' : 'Gelmesi bekleniyor') : `${room.seats.length} kişi masada`;
  return (
    <View style={[styles.bar, { borderColor: tone.line }, cam && styles.panel]}>
      {cam && <Glass frost radius={28} tint={alpha(tone.card, 0.45)} />}
      <Pressable accessibilityRole="button" accessibilityLabel={`${room.title} odasına dön`} onPress={() => router.push(`/oda/${room.id}`)} style={styles.main}>
        {shown && <Avatar url={shown.photo} name={shown.name} size={40} border={talker ? tone.accent : tone.line} />}
        <View style={{ flex: 1 }}>
          <Txt v="label" c={tone.ink} numberOfLines={1} style={{ fontSize: 15, lineHeight: 19 }}>{roomName(room, me.id)}</Txt>
          <Txt v="small" c={talker || room.requests.length ? tone.accent : tone.muted} numberOfLines={1}>{line}</Txt>
        </View>
      </Pressable>
      {cams[me.id] && <IconButton icon={Video} label="Kameranı kapat" active tint={tone.onAccent} ground={tone.accent} onPress={() => { if (!camBusy) void setCam(false); }} />}
      {!muted && voice === 'connected' && (
        <IconButton icon={micOn ? Mic : MicOff} label={micOn ? 'Mikrofonu kapat' : 'Mikrofonu aç'} active={micOn} tint={micOn ? tone.onAccent : tone.ink} ground={micOn ? tone.accent : tone.raised} onPress={() => { if (!micBusy) void setMic(!micOn); }} />
      )}
      <IconButton icon={LogOut} label="Masadan kalk" tint={tone.ink} ground={tone.raised} onPress={() => void leave()} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9 },
  panel: { borderBottomWidth: 0, marginHorizontal: 20, marginBottom: 4, height: 62, paddingHorizontal: 9 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 44 },
});
