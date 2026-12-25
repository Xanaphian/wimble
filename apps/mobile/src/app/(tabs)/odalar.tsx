import { DISTRICTS, labelOf, ROOM_TOPICS, type RoomSummary, type RoomTopic } from '@wimble/shared';
import { router } from 'expo-router';
import { Clapperboard, Clock, Coffee, DoorOpen, Gamepad, Heart, Lock, MapPin, Moon, Music, Plane, Plus, Utensils, type LucideIcon } from '@/ui/icons';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useLift } from '@/features/deckTone';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MiniTable } from '@/features/Table';
import { api } from '@/lib/api';
import { closesIn, distance } from '@/lib/format';
import { useRoom } from '@/lib/room';
import { useLive, useMe } from '@/lib/session';
import { useResource } from '@/lib/useResource';
import { Ambient } from '@/ui/Ambient';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/forms';
import { useOverlay } from '@/ui/Overlay';
import { Empty, TabHeader } from '@/ui/Screen';
import { Photo } from '@/ui/Photo';
import { alpha, color, gutter, isLight, radius, toneOf } from '@/ui/theme';
import { ToneProvider, TopFade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

const topicIcon: Record<RoomTopic, LucideIcon> = {
  sohbet: Coffee, muzik: Music, film: Clapperboard, iliski: Heart, gece: Moon, oyun: Gamepad, yemek: Utensils, gezi: Plane,
};

/** Oda kartı yukarıdan aşağı tek sırayla okunur: konu, başlık, kimler var, kaç yer boş, düğme. */
function RoomCard({ room, waiting, busy, onEnter }: { room: RoomSummary; waiting: boolean; busy: boolean; onEnter: () => void }) {
  const me = useMe();
  const here = room.seats.some((s) => s.userId === me.id);
  const mine = room.ownerId === me.id;
  // Bir sandalye her zaman oda sahibine ayrılır.
  const full = !here && !mine && room.seats.filter((s) => s.userId !== room.ownerId).length >= room.capacity - 1;
  const label = here ? 'Masaya dön' : mine ? 'Odana otur' : waiting ? 'Onay bekleniyor' : full ? 'Masa dolu' : room.entry === 'approval' ? 'Girmek iste' : 'Masaya otur';
  const tone = toneOf(room.seats[0]?.photo);
  const Topic = topicIcon[room.topic];
  const shown = room.seats.slice(0, room.seats.length > 4 ? 3 : 4);
  const more = room.seats.length - shown.length;
  const free = room.capacity - room.seats.length;
  return (
    <ToneProvider tone={tone}>
      <View style={[styles.card, { backgroundColor: color.card, boxShadow: isLight() ? '0 1px 2px rgba(40,50,90,0.08), 0 10px 28px rgba(40,50,90,0.10)' : 'inset 0 1px 0 rgba(255,255,255,0.12)' }]}>
        <View style={styles.between}>
          <View style={[styles.topic, { backgroundColor: alpha(tone.accent, 0.16) }]}>
            <Topic size={16} color={tone.accent} strokeWidth={2.5} />
            <Txt v="label" c={tone.accent} style={{ fontSize: 14, lineHeight: 18 }}>{labelOf(ROOM_TOPICS, room.topic)}</Txt>
          </View>
          <View style={styles.fact}><Clock size={15} color={color.muted} strokeWidth={2.4} /><Txt v="small" c={color.muted}>{closesIn(room.closesAt)}</Txt></View>
        </View>
        <View style={{ gap: 6 }}>
          <Txt v="heading" style={{ fontSize: 25, lineHeight: 30 }}>{room.title}</Txt>
          <View style={styles.fact}><MapPin size={15} color={color.muted} strokeWidth={2.4} /><Txt v="small" c={color.muted}>{labelOf(DISTRICTS, room.district)}{room.distanceKm >= 1 ? `, ${distance(room.distanceKm)}` : ''}</Txt></View>
        </View>
        {room.seats.length > 0 && (
          <View style={styles.people}>
            {shown.map((s) => (
              <View key={s.userId} style={styles.person}>
                <Photo url={s.photo} name={s.name} style={styles.face} />
                <Txt v="small" c={color.ink} center numberOfLines={1}>{s.userId === me.id ? 'Sen' : s.name}</Txt>
              </View>
            ))}
            {more > 0 && <View style={styles.person}><View style={[styles.face, styles.more, { backgroundColor: alpha(tone.accent, 0.16) }]}><Txt v="heading" c={tone.accent}>+{more}</Txt></View><Txt v="small" c={color.muted} center>kişi daha</Txt></View>}
            {Array.from({ length: 4 - shown.length - (more > 0 ? 1 : 0) }, (_, i) => <View key={i} style={styles.person} />)}
          </View>
        )}
        <View style={styles.between} accessible accessibilityLabel={`${room.capacity} sandalyeden ${room.seats.length} dolu`}>
          <View style={{ flexDirection: 'row', gap: 5, flex: 1 }}>
            {Array.from({ length: room.capacity }, (_, i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < room.seats.length ? tone.accent : alpha(color.ink, 0.13) }} />)}
          </View>
          <Txt v="small" c={color.ink} style={{ minWidth: 72, textAlign: 'right' }}>{!room.seats.length ? 'Masa boş' : free ? `${free} yer boş` : 'Yer yok'}</Txt>
        </View>
        <Button title={label} icon={!here && !mine && room.entry === 'approval' ? Lock : undefined} kind="live" vivid disabled={full || waiting} busy={busy} onPress={onEnter} />
      </View>
    </ToneProvider>
  );
}

export default function Rooms() {
  const me = useMe();
  const lift = useLift();
  const { top } = useSafeAreaInsets();
  const { toast } = useOverlay();
  const { enter } = useRoom();
  const { data, error, refresh } = useResource(api.rooms, ['room', 'room_left', 'room_accepted']);
  const [topic, setTopic] = useState<RoomTopic | null>(null);
  const [waiting, setWaiting] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Yanıt gelince düğme yeniden kullanılabilir.
  useLive((e) => { if (e.type === 'room_accepted' || e.type === 'room_left') setWaiting((w) => w.filter((id) => id !== e.roomId)); });

  const topics = ROOM_TOPICS.filter((t) => data?.some((r) => r.topic === t.id));
  const active = topics.some((t) => t.id === topic) ? topic : null;
  const list = data?.filter((r) => !active || r.topic === active) ?? [];
  const ownRoom = data?.some((r) => r.ownerId === me.id);

  const open = async (room: RoomSummary) => {
    setBusy(room.id);
    const result = await enter(room.id);
    setBusy(null);
    if (result === 'in') router.push(`/oda/${room.id}`);
    if (result === 'pending') {
      setWaiting((w) => [...w, room.id]);
      toast('İsteğin oda sahibine gitti. Kabul edince haber vereceğiz.');
    }
    if (!result) void refresh();
  };

  const header = <TabHeader title="Odalar" right={!ownRoom && !!data?.length && <Button compact title="Oda aç" icon={Plus} kind="live" onPress={() => router.push('/oda/yeni')} />} />;
  return (
    <View style={{ flex: 1 }}>
      <Ambient />
      {!data?.length && header}
      {!data && !error && <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
      {!data && error && <Empty title="Odalar açılamadı" text={error} action={<Button title="Yeniden dene" onPress={refresh} />} />}
      {data?.length === 0 && (
        <Empty title="Açık masa yok" text="İlk masayı sen kur. Bir konu seç, sandalye sayısını ayarla, gelenlerle konuş." action={<Button title="Oda aç" kind="live" icon={DoorOpen} onPress={() => router.push('/oda/yeni')} />}>
          <MiniTable seats={[]} capacity={8} size={150} />
        </Empty>
      )}
      {!!data?.length && (
        <FlatList
          data={list} keyExtractor={(r) => r.id} contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 24 + lift, gap: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={color.accent} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}
          ListHeaderComponent={<View style={{ marginHorizontal: -gutter }}>{header}{topics.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter, paddingVertical: 4 }}>
              <Chip label="Hepsi" on={!active} onPress={() => setTopic(null)} />
              {topics.map((t) => <Chip key={t.id} label={t.label} on={active === t.id} onPress={() => setTopic(t.id)} />)}
            </ScrollView>
          )}</View>}
          renderItem={({ item }) => <RoomCard room={item} waiting={waiting.includes(item.id) && !item.seats.some((s) => s.userId === me.id)} busy={busy === item.id} onEnter={() => open(item)} />}
        />
      )}
      {!!data?.length && <TopFade height={top + 14} color={color.ground} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.l, padding: 18, gap: 16 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  topic: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 32, borderRadius: 16, paddingHorizontal: 12 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  people: { flexDirection: 'row', gap: 10 },
  person: { flex: 1, gap: 6 },
  face: { width: '100%', aspectRatio: 0.86, borderRadius: 16 },
  more: { alignItems: 'center', justifyContent: 'center' },
});
