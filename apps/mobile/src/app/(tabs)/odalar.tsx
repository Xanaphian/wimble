import { CROWDS, labelOf, placeName, ROOM_TOPICS, type RoomSummary, type RoomTopic } from '@wimble/shared';
import { router } from 'expo-router';
import { Clapperboard, Coffee, DoorOpen, Gamepad, Heart, Lock, Moon, Music, Plane, Plus, Utensils, type LucideIcon } from '@/ui/icons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useLift } from '@/features/deckTone';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MiniTable } from '@/features/Table';
import { api } from '@/lib/api';
import { closesIn, distance } from '@/lib/format';
import { useRoom } from '@/lib/room';
import { useMe } from '@/lib/session';
import { useResource } from '@/lib/useResource';
import { Ambient } from '@/ui/Ambient';
import { Button, glass, TextButton } from '@/ui/Button';
import { Chip } from '@/ui/forms';
import { useOverlay } from '@/ui/Overlay';
import { Empty, TabHeader } from '@/ui/Screen';
import { Avatar, Photo } from '@/ui/Photo';
import { alpha, color, gutter, nightOf, radius } from '@/ui/theme';
import { Fade, ToneProvider, TopFade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

const topicIcon: Record<RoomTopic, LucideIcon> = {
  sohbet: Coffee, muzik: Music, film: Clapperboard, iliski: Heart, gece: Moon, oyun: Gamepad, yemek: Utensils, gezi: Plane,
};

/** Oda kartı bir afiş: ilk oturanın fotoğrafı bütün kartı kaplar, bilgiler üstünde durur. */
function RoomCard({ room, busy, onEnter }: { room: RoomSummary; busy: boolean; onEnter: () => void }) {
  const me = useMe();
  const waiting = room.mine === 'pending';
  // İzni olan yeniden sormaz.
  const asks = room.entry === 'approval' && room.mine !== 'approved';
  const here = room.seats.some((s) => s.userId === me.id);
  const mine = room.ownerId === me.id;
  // Bir sandalye her zaman oda sahibine ayrılır.
  const full = !here && !mine && room.seats.filter((s) => s.userId !== room.ownerId).length >= room.capacity - 1;
  const label = here ? 'Dön' : mine ? 'Odana otur' : waiting ? 'Bekleniyor' : full ? 'Masa dolu' : asks ? 'Girmek iste' : 'Otur';
  const Topic = topicIcon[room.topic];
  const [face, ...others] = room.seats;
  // Uzun yazılı düğmenin yanında yüzlere daha az yer kalır.
  const slots = (label.length > 6 ? 2 : 4) - (useWindowDimensions().width < 380 ? 1 : 0);
  const shown = others.slice(0, others.length >= slots ? Math.max(1, slots - 2) : Math.max(1, slots - 1));
  const more = others.length - shown.length;
  const free = room.capacity - room.seats.length;
  const night = useMemo(() => ({ ...nightOf(face?.photo), accent: '#FFFFFF', onAccent: '#12151C' }), [face?.photo]);
  return (
    <ToneProvider tone={night}>
      <View style={[styles.card, { backgroundColor: night.raised }]}>
        {face
          ? <Photo url={face.photo} name={face.name} style={StyleSheet.absoluteFill} />
          : <View style={styles.blank}><Topic size={150} color={alpha(night.muted, 0.3)} strokeWidth={1.4} /></View>}
        <Fade height={280} color={night.ground} />
        <View style={styles.between}>
          <View style={styles.pill}><Topic size={16} color="#fff" strokeWidth={2.5} /><Txt v="label" c="#fff" style={styles.pillText}>{labelOf(ROOM_TOPICS, room.topic)}</Txt></View>
          <View style={styles.pill}><Txt v="label" c="#fff" style={styles.pillText}>{closesIn(room.closesAt)}</Txt></View>
        </View>
        <View style={{ gap: 14 }}>
          <View style={{ gap: 5 }}>
            <Txt v="title" c="#fff" style={{ fontSize: 33, lineHeight: 36 }}>{room.title}</Txt>
            <Txt v="label" c={night.muted} style={{ fontSize: 15 }}>{placeName(room.district, room.distanceKm)}{room.distanceKm >= 1 ? `, ${distance(room.distanceKm)}` : ''}{room.crowd === 'all' ? '' : `. ${labelOf(CROWDS, room.crowd)}`}</Txt>
          </View>
          <View style={styles.between}>
            <View style={styles.stack} accessible accessibilityLabel={`${room.capacity} sandalyeden ${room.seats.length} dolu`}>
              {shown.map((s, i) => <View key={s.userId} style={i > 0 && { marginLeft: -11 }}><Avatar url={s.photo} name={s.name} size={44} border="#fff" /></View>)}
              {more > 0 && <View style={[styles.more, { backgroundColor: night.raised }]}><Txt v="tiny" c="#fff">+{more}</Txt></View>}
              <Txt v="label" c="#fff" numberOfLines={1} style={{ fontSize: 15, marginLeft: shown.length ? 10 : 0 }}>{!face ? 'Masa boş' : free ? `${free} yer boş` : 'Yer yok'}</Txt>
            </View>
            <Button title={label} icon={!here && !mine && asks ? Lock : undefined} kind="live" vivid disabled={full || waiting} busy={busy} onPress={onEnter} style={{ minWidth: 112 }} />
          </View>
        </View>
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
  const { data: all, error, refresh } = useResource(api.rooms, ['room', 'room_left', 'room_accepted']);
  const [topic, setTopic] = useState<RoomTopic | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Eşleşmenle kurduğun iki kişilik masa burada değil, sohbette durur.
  const data = all?.filter((r) => !r.pair) ?? null;
  const topics = ROOM_TOPICS.filter((t) => data?.some((r) => r.topic === t.id));
  const active = topics.some((t) => t.id === topic) ? topic : null;
  const list = data?.filter((r) => !active || r.topic === active) ?? [];
  const ownRoom = data?.some((r) => r.ownerId === me.id);

  const open = async (room: RoomSummary) => {
    setBusy(room.id);
    const result = await enter(room.id);
    if (result === 'in') router.push(`/oda/${room.id}`);
    else {
      if (result === 'pending') toast('İsteğin oda sahibine gitti. Kabul edince haber vereceğiz.');
      // Düğme, isteğin yeni durumu gelmeden yeniden açılmasın.
      await refresh();
    }
    setBusy(null);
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
          ListFooterComponent={me.gender === 'woman' && !me.verified && me.selfie !== 'waiting' ? (
            <View style={{ alignItems: 'center' }}><TextButton title="Kadın odalarını görmek için selfie gönder" onPress={() => router.push('/selfie')} /></View>
          ) : undefined}
          renderItem={({ item }) => <RoomCard room={item} busy={busy === item.id} onEnter={() => open(item)} />}
        />
      )}
      {!!data?.length && <TopFade height={top + 14} color={color.ground} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { height: 410, borderRadius: radius.l, overflow: 'hidden', padding: 16, paddingBottom: 18, justifyContent: 'space-between' },
  blank: { position: 'absolute', left: 0, right: 0, top: 0, height: 260, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, borderRadius: 17, paddingHorizontal: 13, backgroundColor: glass },
  pillText: { fontSize: 14, lineHeight: 18 },
  stack: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  more: { width: 44, height: 44, borderRadius: 22, marginLeft: -11, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
