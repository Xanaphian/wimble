import type { Candidate, Message } from '@wimble/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Ellipsis, HeartCrack, User } from '@/ui/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, type TextInputInstance, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PromptCard } from '@/features/ProfileView';
import { useSafety } from '@/features/useSafety';
import { api, errorText } from '@/lib/api';
import { clock } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useLive, useMe } from '@/lib/session';
import { Ambient } from '@/ui/Ambient';
import { Button, IconButton } from '@/ui/Button';
import { Composer } from '@/ui/Composer';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Avatar } from '@/ui/Photo';
import { Empty, goBack } from '@/ui/Screen';
import { color, gutter, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const merge = (a: Message[], b: Message[]) => [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => x.id - y.id);

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const { matches, refresh } = useInbox();
  const { sheet, toast } = useOverlay();
  const attempt = useAttempt();
  const safety = useSafety();
  const { top, bottom } = useSafeAreaInsets();
  const match = matches?.find((m) => m.id === id);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [person, setPerson] = useState<Candidate | null>(null);
  const [draft, setDraft] = useState('');
  const more = useRef(true);
  const loadingMore = useRef(false);
  const input = useRef<TextInputInstance>(null);

  const load = useCallback(async () => {
    try {
      const list = await api.messages(id);
      setMessages((old) => {
        if (!old) more.current = list.length === 50;
        return merge(old ?? [], list);
      });
      setError(null);
      await api.markRead(id);
      await refresh();
    } catch (e) {
      setError(errorText(e));
    }
  }, [id, refresh]);
  useEffect(() => void load(), [load]);
  const personId = match?.person.id;
  useEffect(() => { if (personId) api.person(personId).then(setPerson, () => {}); }, [personId]);

  useLive((event) => {
    if (event.type === 'ready') void load();
    if (event.type === 'message' && event.message.matchId === id) {
      setMessages((old) => merge(old ?? [], [event.message]));
      if (event.message.senderId !== me.id) void api.markRead(id).then(refresh, () => {});
    }
    if (event.type === 'read' && event.matchId === id) {
      const now = new Date().toISOString();
      setMessages((old) => old?.map((m) => (m.senderId === me.id && m.id <= event.upTo && !m.readAt ? { ...m, readAt: now } : m)) ?? null);
    }
    if (event.type === 'unmatch' && event.matchId === id) {
      toast('Bu eşleşme sona erdi.');
      goBack();
    }
  });

  const older = async () => {
    const first = messages?.[0];
    if (!first || !more.current || loadingMore.current) return;
    loadingMore.current = true;
    const list = await attempt(() => api.messages(id, first.id));
    if (list) {
      more.current = list.length === 50;
      setMessages((old) => merge(list, old ?? []));
    }
    loadingMore.current = false;
  };
  const send = async (text: string) => {
    const sent = await attempt(() => api.sendMessage(id, text));
    if (sent) setMessages((old) => merge(old ?? [], [sent]));
    return !!sent;
  };

  const name = match?.person.name ?? '';
  const list = [...(messages ?? [])].reverse();
  const lastRead = list.find((m) => m.senderId === me.id && m.readAt)?.id;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Ambient />
      <View style={[styles.header, { paddingTop: top + 6 }]}>
        <IconButton icon={ArrowLeft} label="Geri" onPress={goBack} />
        {match && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${name}, profili aç`} onPress={() => router.push(`/kisi/${match.person.id}`)} style={styles.who}>
            <Avatar url={match.person.photo} name={name} size={42} />
            <View style={{ flex: 1 }}>
              <Txt v="label">{name}, {match.person.age}</Txt>
              {match.source === 'room' && match.roomTitle && <Txt v="small" c={color.muted} numberOfLines={1}>“{match.roomTitle}” masasında tanıştınız</Txt>}
            </View>
          </Pressable>
        )}
        {match && (
          <IconButton icon={Ellipsis} label="Seçenekler" onPress={() => sheet({
            title: name,
            actions: [
              { label: 'Profili gör', icon: User, onPress: () => router.push(`/kisi/${match.person.id}`) },
              { label: 'Eşleşmeyi kaldır', icon: HeartCrack, onPress: () => sheet({ title: 'Eşleşme kaldırılsın mı?', text: 'Mesajlarınız ikinizden de silinir.', actions: [{ label: 'Eşleşmeyi kaldır', danger: true, onPress: () => attempt(() => api.unmatch(id)) }] }) },
              ...safety(match.person, () => {}),
            ],
          })} />
        )}
      </View>
      {error && !messages && <Empty title="Sohbet açılamadı" text={error} action={<Button title="Yeniden dene" onPress={load} />} />}
      {!messages && !error && <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
      {messages?.length === 0 && (
        <ScrollView contentContainerStyle={{ padding: gutter, gap: 14 }}>
          <Txt v="heading">{name} bunları anlatmış</Txt>
          <Txt c={color.muted}>Birine dokun, sözü oradan aç.</Txt>
          {person?.prompts.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" onPress={() => { setDraft(`“${p.answer}” demişsin. `); input.current?.focus(); }} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <PromptCard {...p} />
            </Pressable>
          ))}
        </ScrollView>
      )}
      {!!messages?.length && (
        <FlatList
          inverted data={list} keyExtractor={(m) => String(m.id)} onEndReached={older} onEndReachedThreshold={0.4} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 14 }}
          renderItem={({ item: m, index }) => {
            const mine = m.senderId === me.id;
            const last = list[index - 1]?.senderId !== m.senderId;
            return (
              <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginBottom: last ? 10 : 3 }}>
                <View style={[styles.bubble, mine ? styles.mine : styles.theirs, last && (mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 })]}>
                  <Txt c={mine ? color.onAccent : color.ink}>{m.body}</Txt>
                </View>
                {last && <Txt v="tiny" c={color.muted} style={{ marginTop: 3, marginHorizontal: 6 }}>{clock(m.createdAt)}{m.id === lastRead ? ', görüldü' : ''}</Txt>}
              </View>
            );
          }}
        />
      )}
      {messages && <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: bottom + 8 }}><Composer ref={input} value={draft} onChange={setDraft} onSend={send} placeholder={name ? `${name} için yaz` : 'Mesaj yaz'} /></View>}
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 9, backgroundColor: color.card, borderBottomWidth: 1, borderColor: color.line },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  bubble: { maxWidth: '80%', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22 },
  mine: { backgroundColor: color.accent },
  theirs: { backgroundColor: color.raised },
}));
