import type { MatchSummary } from '@wimble/shared';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { shortTime } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useMe } from '@/lib/session';
import { useLift } from '@/features/deckTone';
import { Ambient } from '@/ui/Ambient';
import { Button } from '@/ui/Button';
import { Avatar, Photo } from '@/ui/Photo';
import { Empty, TabHeader } from '@/ui/Screen';
import { color, gutter, radius, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const open = (m: MatchSummary) => router.push(`/sohbet/${m.id}`);

export default function Chats() {
  const me = useMe();
  const lift = useLift();
  const { matches, error, refresh } = useInbox();
  const fresh = matches?.filter((m) => !m.lastMessage) ?? [];
  const chats = matches?.filter((m) => m.lastMessage) ?? [];
  return (
    <View style={{ flex: 1 }}>
      <Ambient />
      <TabHeader title="Mesajlar" />
      {!matches && !error && <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
      {!matches && error && <Empty title="Mesajlar açılamadı" text={error} action={<Button title="Yeniden dene" onPress={refresh} />} />}
      {matches?.length === 0 && <Empty title="Henüz eşleşmen yok" text="Biriyle karşılıklı beğenince sohbetiniz burada açılır." action={<Button title="Keşfet’e dön" onPress={() => router.navigate('/')} />} />}
      {!!matches?.length && (
        <FlatList
          data={chats} keyExtractor={(m) => m.id} contentContainerStyle={{ paddingBottom: 24 + lift }}
          ListHeaderComponent={fresh.length ? (
            <View style={{ gap: 12, paddingBottom: 18 }}>
              <Txt v="heading" style={{ paddingHorizontal: gutter }}>Yeni eşleşmeler</Txt>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: gutter }}>
                {fresh.map((m) => (
                  <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`${m.person.name} ile yazış`} onPress={() => open(m)} style={({ pressed }) => ({ width: 104, gap: 6, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
                    <Photo url={m.person.photo} name={m.person.name} style={styles.fresh} />
                    <Txt v="label" numberOfLines={1}>{m.person.name}</Txt>
                    <Txt v="tiny" c={m.source === 'room' ? color.accent : color.muted} numberOfLines={1} style={{ marginTop: -5 }}>{m.source === 'room' ? 'Odadan' : shortTime(m.createdAt)}</Txt>
                  </Pressable>
                ))}
              </ScrollView>
              {chats.length > 0 && <Txt v="heading" style={{ paddingHorizontal: gutter, paddingTop: 10 }}>Sohbetler</Txt>}
            </View>
          ) : undefined}
          renderItem={({ item: m }) => {
            const mine = m.lastMessage!.senderId === me.id;
            return (
              <Pressable accessibilityRole="button" onPress={() => open(m)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: color.raised }]}>
                <Avatar url={m.person.photo} name={m.person.name} size={60} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="label">{m.person.name}</Txt>
                  <Txt v={m.unread ? 'strong' : 'body'} c={m.unread ? color.ink : color.muted} numberOfLines={1} style={{ fontSize: 15 }}>{mine ? 'Sen: ' : ''}{m.lastMessage!.body}</Txt>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Txt v="tiny" c={color.muted}>{shortTime(m.lastMessage!.createdAt)}</Txt>
                  <View style={m.unread ? styles.count : { height: 22 }}>{m.unread > 0 && <Txt v="tiny" c={color.onAccent}>{m.unread}</Txt>}</View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  fresh: { width: 104, height: 134, borderRadius: radius.m },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: gutter, paddingVertical: 11 },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
}));
