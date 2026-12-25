import { DISTRICTS, labelOf, ROOM_TOPICS, type RoomSummary, type RoomTopic } from '@wimble/shared';
import { router } from 'expo-router';
import { DoorOpen, Lock, Plus } from '@/ui/icons';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { MiniTable } from '@/features/Table';
import { api } from '@/lib/api';
import { closesIn, distance } from '@/lib/format';
import { useRoom } from '@/lib/room';
import { useLive, useMe } from '@/lib/session';
import { useResource } from '@/lib/useResource';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/forms';
import { useOverlay } from '@/ui/Overlay';
import { Empty, TabHeader } from '@/ui/Screen';
import { Photo } from '@/ui/Photo';
import { color, gutter, radius, toneOf } from '@/ui/theme';
import { Curve, ToneProvider } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

function RoomCard({ room, waiting, busy, onEnter }: { room: RoomSummary; waiting: boolean; busy: boolean; onEnter: () => void }) {
  const me = useMe();
  const width = Math.min(useWindowDimensions().width, 480) - gutter * 2;
  const here = room.seats.some((s) => s.userId === me.id);
  const mine = room.ownerId === me.id;
  // Bir sandalye her zaman oda sahibine ayrılır.
  const full = !here && !mine && room.seats.filter((s) => s.userId !== room.ownerId).length >= room.capacity - 1;
  const names = room.seats.slice(0, 3).map((s) => s.name).join(', ');
  const label = here ? 'Masaya dön' : mine ? 'Odana otur' : waiting ? 'Onay bekleniyor' : full ? 'Masa dolu' : room.entry === 'approval' ? 'Girmek iste' : 'Masaya otur';
  const tone = toneOf(room.seats[0]?.photo);
  return (
    <ToneProvider tone={tone}>
      <View style={[styles.card, { backgroundColor: tone.card }]}>
        {room.seats.length > 0 && (
          <View style={styles.strip}>
            {room.seats.slice(0, 4).map((s, i) => <Photo key={s.userId} url={s.photo} name={s.name} style={{ flex: i === 0 ? 1.7 : 1 }} />)}
            <Curve width={width} height={62} depth={28} shadow={26} tone={{ ...tone, ground: tone.card }} />
          </View>
        )}
        <View style={[styles.body, !room.seats.length && { paddingTop: 20 }]}>
          <Txt v="small" c={tone.accent}>{labelOf(ROOM_TOPICS, room.topic)}</Txt>
          <Txt v="heading" center style={{ fontSize: 24, lineHeight: 29 }}>{room.title}</Txt>
          <Txt v="small" c={tone.muted} center>{room.seats.length ? `${names}${room.seats.length > 3 ? ` ve ${room.seats.length - 3} kişi daha` : ''}` : 'Masa şu an boş'}</Txt>
          <Txt v="small" c={tone.muted} center>{labelOf(DISTRICTS, room.district)}{room.distanceKm >= 1 ? `, ${distance(room.distanceKm)}` : ''}, {room.seats.length}/{room.capacity} dolu, {closesIn(room.closesAt)}</Txt>
          <Button title={label} icon={!here && !mine && room.entry === 'approval' ? Lock : undefined} kind="live" disabled={full || waiting} busy={busy} onPress={onEnter} style={{ alignSelf: 'stretch', marginTop: 10 }} />
        </View>
      </View>
    </ToneProvider>
  );
}

export default function Rooms() {
  const me = useMe();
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

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title="Odalar" right={!ownRoom && !!data?.length && <Button compact title="Oda aç" icon={Plus} kind="live" onPress={() => router.push('/oda/yeni')} />} />
      {!data && !error && <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
      {!data && error && <Empty title="Odalar açılamadı" text={error} action={<Button title="Yeniden dene" onPress={refresh} />} />}
      {data?.length === 0 && (
        <Empty title="Açık masa yok" text="İlk masayı sen kur. Bir konu seç, sandalye sayısını ayarla, gelenlerle konuş." action={<Button title="Oda aç" kind="live" icon={DoorOpen} onPress={() => router.push('/oda/yeni')} />}>
          <MiniTable seats={[]} capacity={8} size={150} />
        </Empty>
      )}
      {!!data?.length && (
        <FlatList
          data={list} keyExtractor={(r) => r.id} contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 24, gap: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={color.accent} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}
          ListHeaderComponent={topics.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter, paddingVertical: 4 }}>
              <Chip label="Hepsi" on={!active} onPress={() => setTopic(null)} />
              {topics.map((t) => <Chip key={t.id} label={t.label} on={active === t.id} onPress={() => setTopic(t.id)} />)}
            </ScrollView>
          ) : undefined}
          renderItem={({ item }) => <RoomCard room={item} waiting={waiting.includes(item.id) && !item.seats.some((s) => s.userId === me.id)} busy={busy === item.id} onEnter={() => open(item)} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.l, overflow: 'hidden' },
  strip: { height: 190, flexDirection: 'row', gap: 2 },
  body: { paddingHorizontal: 18, paddingBottom: 18, gap: 4, alignItems: 'center' },
});
