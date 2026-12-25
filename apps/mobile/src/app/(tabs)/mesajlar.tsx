import { labelOf, ROOM_TOPICS, type MatchSummary } from '@wimble/shared';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { shortTime } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useMe } from '@/lib/session';
import { useResource } from '@/lib/useResource';
import { useLift } from '@/features/deckTone';
import { Ambient } from '@/ui/Ambient';
import { Button } from '@/ui/Button';
import { Panel } from '@/ui/Panel';
import { Avatar, Photo } from '@/ui/Photo';
import { Empty, TabHeader } from '@/ui/Screen';
import { color, gutter, radius, themed } from '@/ui/theme';
import { Fade, TopFade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

const open = (m: MatchSummary) => router.push(`/sohbet/${m.id}`);

/** Yeni eşleşme: yüzü büyük, adı fotoğrafın üstünde. */
function Fresh({ match: m }: { match: MatchSummary }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${m.person.name} ile yazış`} onPress={() => open(m)} style={({ pressed }) => [styles.fresh, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <Photo url={m.person.photo} name={m.person.name} style={StyleSheet.absoluteFill} />
      <Fade height={100} color="#0b0f1a" />
      <View style={styles.freshText}>
        <Txt v="heading" c="#fff" numberOfLines={1}>{m.person.name}</Txt>
        <Txt v="small" c="rgba(255,255,255,0.82)" numberOfLines={1}>{m.source === 'room' ? 'Masada tanıştınız' : 'İlk sözü sen yaz'}</Txt>
      </View>
    </Pressable>
  );
}

function ChatRow({ match: m, mine }: { match: MatchSummary; mine: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => open(m)} style={({ pressed }) => ({ marginHorizontal: gutter, marginBottom: 10, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Panel style={styles.row}>
        <Avatar url={m.person.photo} name={m.person.name} size={62} border={m.unread ? color.accent : undefined} />
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="label" style={{ fontSize: 18 }}>{m.person.name}</Txt>
          <Txt v={m.unread ? 'strong' : 'body'} c={m.unread ? color.ink : color.muted} numberOfLines={1} style={{ fontSize: 15 }}>{mine ? 'Sen: ' : ''}{m.lastMessage!.body}</Txt>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Txt v="tiny" c={m.unread ? color.accent : color.muted}>{shortTime(m.lastMessage!.createdAt)}</Txt>
          <View style={m.unread ? styles.count : { height: 22 }}>{m.unread > 0 && <Txt v="tiny" c={color.onAccent}>{m.unread}</Txt>}</View>
        </View>
      </Panel>
    </Pressable>
  );
}

/** Konuşacak kimse azken de ekran boş kalmaz: şu an açık masalar. */
function OpenTables() {
  const rooms = useResource(api.rooms, ['room']).data?.filter((r) => r.seats.length > 0).slice(0, 3);
  if (!rooms?.length) return null;
  return (
    <View style={{ gap: 12, paddingTop: 18 }}>
      <Txt v="heading" style={{ paddingHorizontal: gutter }}>Şu an açık masalar</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: gutter }}>
        {rooms.map((r) => (
          <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`${r.title}, odalara git`} onPress={() => router.navigate('/odalar')} style={({ pressed }) => ({ width: 218, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <Panel style={{ gap: 12, flex: 1 }}>
              <View style={{ flexDirection: 'row' }}>{r.seats.slice(0, 4).map((s, i) => <View key={s.userId} style={{ marginLeft: i ? -12 : 0 }}><Avatar url={s.photo} name={s.name} size={44} border={color.card} /></View>)}</View>
              <View><Txt v="label" numberOfLines={2}>{r.title}</Txt><Txt v="small" c={color.muted}>{labelOf(ROOM_TOPICS, r.topic)}, {r.seats.length}/{r.capacity} dolu</Txt></View>
            </Panel>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export default function Chats() {
  const me = useMe();
  const lift = useLift();
  const { top } = useSafeAreaInsets();
  const { matches, error, refresh } = useInbox();
  const fresh = matches?.filter((m) => !m.lastMessage) ?? [];
  const chats = matches?.filter((m) => m.lastMessage) ?? [];
  return (
    <View style={{ flex: 1 }}>
      <Ambient />
      {!matches?.length && <TabHeader title="Mesajlar" />}
      {!matches && !error && <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
      {!matches && error && <Empty title="Mesajlar açılamadı" text={error} action={<Button title="Yeniden dene" onPress={refresh} />} />}
      {matches?.length === 0 && (
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 + lift }}>
          <Empty title="Henüz eşleşmen yok" text="Biriyle karşılıklı beğenince sohbetiniz burada açılır." action={<Button title="Keşfet’e dön" onPress={() => router.navigate('/')} />} />
          <OpenTables />
        </ScrollView>
      )}
      {!!matches?.length && (
        <>
          <FlatList
            data={chats} keyExtractor={(m) => m.id} contentContainerStyle={{ paddingBottom: 24 + lift }}
            ListHeaderComponent={
              <View>
                <TabHeader title="Mesajlar" />
                {fresh.length > 0 && (
                  <View style={{ gap: 12, paddingBottom: 20 }}>
                    <Txt v="heading" style={{ paddingHorizontal: gutter }}>Yeni eşleşmeler</Txt>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: gutter }}>{fresh.map((m) => <Fresh key={m.id} match={m} />)}</ScrollView>
                  </View>
                )}
                {chats.length > 0 && fresh.length > 0 && <Txt v="heading" style={{ paddingHorizontal: gutter, paddingBottom: 12 }}>Sohbetler</Txt>}
              </View>
            }
            renderItem={({ item }) => <ChatRow match={item} mine={item.lastMessage!.senderId === me.id} />}
            ListFooterComponent={<OpenTables />}
          />
          <TopFade height={top + 14} color={color.ground} />
        </>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  fresh: { width: 142, height: 190, borderRadius: radius.l, overflow: 'hidden' },
  freshText: { position: 'absolute', left: 14, right: 10, bottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
}));
