import { DISTRICTS, labelOf, ROOM_TOPICS, type RoomSummary, type RoomTopic } from '@wimble/shared';
import { router } from 'expo-router';
import { DoorOpen, Lock, Plus } from '@/ui/icons';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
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
import { color, gutter, radius } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

function RoomCard({ room, waiting, busy, onEnter }: { room: RoomSummary; waiting: boolean; busy: boolean; onEnter: () => void }) {
  const me = useMe();
  const here = room.seats.some((s) => s.userId === me.id);
  const mine = room.ownerId === me.id;
  // Bir sandalye her zaman oda sahibine ayrılır.
  const full = !here && !mine && room.seats.filter((s) => s.userId !== room.ownerId).length >= room.capacity - 1;
  const names = room.seats.slice(0, 3).map((s) => s.name).join(', ');
  const label = here ? 'Masaya dön' : mine ? 'Odana otur' : waiting ? 'Onay bekleniyor' : full ? 'Masa dolu' : room.entry === 'approval' ? 'Girmek iste' : 'Masaya otur';
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <View style={{ flex: 1, gap: 5 }}>
          <Txt v="small" c={color.cherry}>{labelOf(ROOM_TOPICS, room.topic)}</Txt>
          <Txt v="heading" style={{ fontSize: 22, lineHeight: 26 }}>{room.title}</Txt>
          <Txt v="small" c={color.muted}>{labelOf(DISTRICTS, room.district)}{room.distanceKm >= 1 ? `, ${distance(room.distanceKm)}` : ''}</Txt>
          <Txt v="small" c={color.muted}>{closesIn(room.closesAt)}</Txt>
        </View>
        <MiniTable seats={room.seats} capacity={room.capacity} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Txt v="small" c={color.muted} style={{ flex: 1 }} numberOfLines={2}>
          {room.seats.length === 0 ? 'Masa şu an boş' : names + (room.seats.length > 3 ? ` ve ${room.seats.length - 3} kişi daha` : '')}
        </Txt>
        <Button compact title={label} icon={!here && !mine && room.entry === 'approval' ? Lock : undefined} kind={here || mine ? 'live' : 'primary'} disabled={full || waiting} busy={busy} onPress={onEnter} />
      </View>
    </View>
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
      {!data && !error && <ActivityIndicator style={{ flex: 1 }} color={color.cherry} />}
      {!data && error && <Empty title="Odalar açılamadı" text={error} action={<Button title="Yeniden dene" onPress={refresh} />} />}
      {data?.length === 0 && (
        <Empty title="Açık masa yok" text="İlk masayı sen kur. Bir konu seç, sandalye sayısını ayarla, gelenlerle konuş." action={<Button title="Oda aç" kind="live" icon={DoorOpen} onPress={() => router.push('/oda/yeni')} />}>
          <MiniTable seats={[]} capacity={8} size={150} />
        </Empty>
      )}
      {!!data?.length && (
        <FlatList
          data={list} keyExtractor={(r) => r.id} contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 24, gap: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={color.cherry} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}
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
  card: { backgroundColor: color.card, borderRadius: radius.l, borderWidth: 2, borderColor: color.line, padding: 18, gap: 14 },
});
