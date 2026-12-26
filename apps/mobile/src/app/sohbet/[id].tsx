import { FAREWELLS, PAIR_TABLE, riskOf, type Candidate, type MatchSummary, type Message, type Risk } from '@wimble/shared';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, CalendarCheck, Ellipsis, Hand, HeartCrack, Mic, TriangleAlert, User } from '@/ui/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, type TextInputInstance, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openersFor } from '@/features/openers';
import { PromptCard } from '@/features/ProfileView';
import { useSafety } from '@/features/useSafety';
import { api, errorText } from '@/lib/api';
import { when } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useRoom } from '@/lib/room';
import { useLive, useMe } from '@/lib/session';
import { useOnFocus } from '@/lib/useOnFocus';
import { Button, IconButton, TextButton } from '@/ui/Button';
import { Composer } from '@/ui/Composer';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Avatar, Photo } from '@/ui/Photo';
import { Empty, goBack } from '@/ui/Screen';
import { alpha, gutter, isLight, toneOf } from '@/ui/theme';
import { ToneProvider, useTone } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

const merge = (a: Message[], b: Message[]) => [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => x.id - y.id);

/** Sohbetin başı: kiminle, ne zaman, nerede eşleştiniz. */
function Intro({ match: m }: { match: MatchSummary }) {
  const tone = useTone();
  const day = new Date(m.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  return (
    <View style={styles.intro}>
      <Avatar url={m.person.photo} name={m.person.name} size={124} border={tone.accent} />
      <Txt v="title" center c={tone.ink} style={{ marginTop: 8 }}>{m.person.name} ile eşleştiniz</Txt>
      <Txt center c={tone.muted}>{m.source === 'room' && m.roomTitle ? `${day}, “${m.roomTitle}” masasında` : day}</Txt>
    </View>
  );
}

const WARNINGS: Record<Risk, string> = {
  iban: 'Bu mesajda IBAN ya da kart numarası var. Tanımadığın birine para gönderme, kart bilgini paylaşma.',
  money: 'Bu mesajda para konusu geçiyor. Tanımadığın birine para gönderme.',
  link: 'Bu mesajda bağlantı var. Emin değilsen açma, şifreni ya da kodunu yazma.',
  app: 'Başka bir uygulamaya geçersen orada olanları biz göremeyiz. Tanıyana kadar burada kalmak daha güvenli.',
};
/** Yalnızca alıcıya görünür; mesaja bu telefonda bakılır. */
function Warning({ risk, onReport }: { risk: Risk; onReport: () => void }) {
  const tone = useTone();
  return (
    <View style={styles.warning}>
      <TriangleAlert size={18} color={tone.ink} strokeWidth={2.3} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        <Txt v="small" c={tone.ink}>{WARNINGS[risk]}</Txt>
        <View style={{ marginLeft: -12 }}><TextButton title="Şikâyet et" tint={tone.accent} onPress={onReport} /></View>
      </View>
    </View>
  );
}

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
  const { enter, room } = useRoom();
  const more = useRef(true);
  const loadingMore = useRef(false);
  const partingNote = useRef<string | null>(null);
  const input = useRef<TextInputInstance>(null);

  const over = useRef(false);
  const focused = useIsFocused();
  const looking = useRef(focused);
  looking.current = focused;

  /** Yalnızca ekrana gerçekten bakılırken "görüldü" olur. */
  const seen = useCallback(() => {
    if (!looking.current || over.current || AppState.currentState === 'background') return;
    void api.markRead(id).then(refresh, () => {});
  }, [id, refresh]);
  const load = useCallback(async () => {
    try {
      const list = await api.messages(id);
      setMessages((old) => {
        const newest = old?.at(-1)?.id ?? 0;
        // Uzak kalınan sürede bir sayfadan çok mesaj geldiyse arada boşluk kalmasın, baştan yüklenir.
        const gap = list.length === 50 && list[0]!.id > newest;
        if (!old || gap) more.current = list.length === 50;
        return gap ? list : merge(old ?? [], list);
      });
      setError(null);
      seen();
    } catch (e) {
      setError(errorText(e));
    }
  }, [id, seen]);
  useOnFocus(load);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') seen(); });
    return () => sub.remove();
  }, [seen]);

  // Sohbet bitince geri dönülür. Üstte başka bir ekran açıksa o kapanınca; yoksa yanlış ekran kapanırdı.
  const [ended, setEnded] = useState(false);
  const finish = useCallback((note?: string) => {
    if (over.current) return;
    over.current = true;
    if (note) toast(note);
    setEnded(true);
    void refresh();
  }, [refresh, toast]);
  useEffect(() => { if (ended && focused) goBack(); }, [ended, focused]);
  const personId = match?.person.id;
  useEffect(() => { if (personId) api.person(personId).then(setPerson, () => {}); }, [personId]);

  useLive((event) => {
    if (event.type === 'ready') void load();
    if (event.type === 'message' && event.message.matchId === id) {
      setMessages((old) => merge(old ?? [], [event.message]));
      if (event.message.senderId !== me.id) seen();
    }
    if (event.type === 'read' && event.matchId === id) {
      const now = new Date().toISOString();
      setMessages((old) => old?.map((m) => (m.senderId === me.id && m.id <= event.upTo && !m.readAt ? { ...m, readAt: now } : m)) ?? null);
    }
    if (event.type === 'unmatch' && event.matchId === id) finish(partingNote.current ?? 'Bu eşleşme sona erdi.');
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

  const talk = () => attempt(async () => {
    const { id: roomId } = await api.pairTable(id);
    if ((await enter(roomId)) === 'in') router.push(`/oda/${roomId}`);
    await refresh();
  });
  const askTalk = () => {
    if (match?.table) return void talk();
    sheet({
      title: `${name} ile sesli konuş`, text: `İkiniz de oturunca ${PAIR_TABLE.minutes} dakika başlar. İkiniz de isterseniz sürer.${room && !room.pair ? ' Şu anki masandan kalkarsın.' : ''}`,
      actions: [{ label: 'Masaya çağır', icon: Mic, onPress: talk }],
    });
  };
  /** Sohbeti bu taraf bitirir. Canlı bağlantı kopuk olsa da ekran kapanır. */
  const leave = (work: () => Promise<unknown>, note: string) => attempt(async () => {
    partingNote.current = note;
    try {
      await work();
    } catch (e) {
      partingNote.current = null;
      throw e;
    }
    finish(note);
  });
  const farewell = () => sheet({
    title: 'Nazikçe vedalaş', text: 'Seçtiğin mesaj gider ve sohbet iki taraf için de kapanır.',
    actions: FAREWELLS.map((f) => ({ label: f.label, onPress: () => leave(() => api.farewell(id, f.id), 'Vedan gönderildi, sohbet kapandı.') })),
  });

  const tone = toneOf(match?.person.photo);
  const name = match?.person.name ?? '';
  const list = [...(messages ?? [])].reverse();
  const lastRead = list.find((m) => m.senderId === me.id && m.readAt)?.id;

  return (
    <ToneProvider tone={tone}>
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: tone.ground }} behavior="padding">
      {match && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Photo url={match.person.photo} name={name} blur={36} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: alpha(tone.ground, isLight() ? 0.9 : 0.78) }]} />
        </View>
      )}
      <View style={[styles.header, { paddingTop: top + 6, backgroundColor: alpha(tone.card, 0.5) }]}>
        <IconButton icon={ArrowLeft} label="Geri" tint={tone.ink} ground={tone.raised} onPress={() => goBack()} />
        {match && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${name}, profili aç`} onPress={() => router.push(`/kisi/${match.person.id}`)} style={styles.who}>
            <Avatar url={match.person.photo} name={name} size={42} />
            <View style={{ flex: 1 }}>
              <Txt v="label" c={tone.ink}>{name}, {match.person.age}</Txt>
              {match.source === 'room' && match.roomTitle && <Txt v="small" c={tone.muted} numberOfLines={1}>“{match.roomTitle}” masasında tanıştınız</Txt>}
            </View>
          </Pressable>
        )}
        {match && !match.farewell && <IconButton icon={Mic} label={`${name} ile sesli konuş`} tint={tone.ink} ground={tone.raised} onPress={askTalk} />}
        {match && (
          <IconButton icon={Ellipsis} label="Seçenekler" tint={tone.ink} ground={tone.raised} onPress={() => sheet({
            title: name,
            actions: [
              { label: 'Profili gör', icon: User, onPress: () => router.push(`/kisi/${match.person.id}`) },
              ...(match.farewell ? [] : [
                { label: 'Buluşma planla', icon: CalendarCheck, onPress: () => router.push(`/bulusma/${match.id}`) },
                { label: 'Nazikçe vedalaş', icon: Hand, onPress: farewell },
              ]),
              { label: 'Eşleşmeyi kaldır', icon: HeartCrack, onPress: () => sheet({ title: 'Eşleşme kaldırılsın mı?', text: 'Sohbet ikinizden de kalkar. 30 gün boyunca Biten sohbetler’den onu şikâyet edebilirsin.', actions: [{ label: 'Eşleşmeyi kaldır', danger: true, onPress: () => leave(() => api.unmatch(id), 'Bu eşleşme sona erdi.') }] }) },
              ...safety(match.person, finish),
            ],
          })} />
        )}
      </View>
      {match?.table?.waiting && !match.farewell && room?.id !== match.table.roomId && (
        <View style={[styles.invite, { backgroundColor: alpha(tone.card, 0.5) }]}>
          <Txt v="strong" c={tone.ink} style={{ flex: 1 }}>{name} seni sesli masada bekliyor</Txt>
          <Button compact title="Otur" onPress={() => void talk()} />
        </View>
      )}
      {error && !messages && <Empty title="Sohbet açılamadı" text={error} action={<Button title="Yeniden dene" onPress={load} />} />}
      {!messages && !error && <ActivityIndicator style={{ flex: 1 }} color={tone.ink} />}
      {messages?.length === 0 && (
        <ScrollView contentContainerStyle={{ padding: gutter, gap: 14 }}>
          {match && <Intro match={match} />}
          <Txt v="strong" center c={tone.muted}>Birine dokun, sözü oradan aç.</Txt>
          {person && openersFor(me, person).map((o) => (
            <Pressable key={o.interest} accessibilityRole="button" onPress={() => { setDraft(o.text); input.current?.focus(); }}
              style={({ pressed }) => [styles.opener, { backgroundColor: alpha(tone.raised, 0.86), transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
              <Txt v="small" c={tone.accent}>{o.shared ? `${o.interest}, ikiniz de seviyorsunuz` : o.interest}</Txt>
              <Txt v="strong" c={tone.ink}>{o.text}</Txt>
            </Pressable>
          ))}
          {person?.prompts.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" onPress={() => { setDraft(`“${p.answer}” demişsin. `); input.current?.focus(); }} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <PromptCard {...p} />
            </Pressable>
          ))}
        </ScrollView>
      )}
      {!!messages?.length && (
        <FlatList
          inverted data={list} keyExtractor={(m) => String(m.id)} onEndReached={older} onEndReachedThreshold={0.4} ListFooterComponent={match && !more.current ? <Intro match={match} /> : undefined} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 14 }}
          renderItem={({ item: m, index }) => {
            const mine = m.senderId === me.id;
            const last = list[index - 1]?.senderId !== m.senderId;
            const risk = mine ? null : riskOf(m.body);
            return (
              <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginBottom: last ? 10 : 3 }}>
                <View style={[styles.bubble, { backgroundColor: mine ? tone.accent : alpha(tone.raised, 0.86) }, last && (mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 })]}>
                  <Txt c={mine ? tone.onAccent : tone.ink}>{m.body}</Txt>
                </View>
                {risk && match && <Warning risk={risk} onReport={() => safety(match.person, finish)[0]!.onPress()} />}
                {last && <Txt v="tiny" c={tone.muted} style={{ marginTop: 3, marginHorizontal: 6 }}>{when(m.createdAt)}{m.id === lastRead ? ', görüldü' : ''}</Txt>}
              </View>
            );
          }}
        />
      )}
      {messages && match?.farewell && <View style={{ padding: 20, paddingBottom: bottom + 20, gap: 12 }}><Txt center c={tone.muted}>{name} nazikçe vedalaştı. Bu sohbet kapandı.</Txt><Button kind="quiet" title="Sohbeti kaldır" onPress={() => leave(() => api.unmatch(id), 'Sohbet kaldırıldı.')} /></View>}
      {messages && !match?.farewell && <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: bottom + 8 }}><Composer ref={input} value={draft} onChange={setDraft} onSend={send} placeholder={name ? `${name} için yaz` : 'Mesaj yaz'} /></View>}
    </KeyboardAvoidingView>
    </ToneProvider>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, paddingBottom: 9 },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  opener: { borderRadius: 22, paddingHorizontal: 18, paddingVertical: 14, gap: 3 },
  bubble: { maxWidth: '80%', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22 },
  warning: { flexDirection: 'row', gap: 9, maxWidth: '86%', paddingHorizontal: 6, paddingTop: 8 },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10 },
  intro: { alignItems: 'center', gap: 4, paddingTop: 26, paddingBottom: 22 },
});
