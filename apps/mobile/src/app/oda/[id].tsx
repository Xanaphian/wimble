import { DISTRICTS, labelOf, PAIR_TABLE, type Seat } from '@wimble/shared';
import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { ChevronDown, DoorClosed, Ellipsis, Heart, LogOut, Mic, MicOff, RefreshCw, User, UserX, Video, VideoOff } from '@/ui/icons';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Keyboard, KeyboardAvoidingView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Wall } from '@/features/Wall';
import { useSafety } from '@/features/useSafety';
import { api } from '@/lib/api';
import { closesIn, countdown } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useNow } from '@/lib/useNow';
import { roomName, useRoom } from '@/lib/room';
import { useMe } from '@/lib/session';
import { Button, IconButton, RoundButton } from '@/ui/Button';
import { Composer } from '@/ui/Composer';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Avatar } from '@/ui/Photo';
import { goBack } from '@/ui/Screen';
import { color, radius, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const subs = [Keyboard.addListener('keyboardDidShow', () => setOpen(true)), Keyboard.addListener('keyboardDidHide', () => setOpen(false))];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return open;
}

export default function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const { room, voice, speaking, mics, micBusy, cams, camBusy, setMic, setCam, flipCam, leave, reconnectVoice, refresh } = useRoom();
  const { matches } = useInbox();
  const { sheet, toast } = useOverlay();
  const attempt = useAttempt();
  const safety = useSafety();
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const typing = useKeyboardOpen();
  const [draft, setDraft] = useState('');
  const leaving = useRef(false);
  const warned = useRef(false);

  const now = useNow(1000);
  const pair = useRef(false);
  const gone = !room || room.id !== id;
  // İki kişilik masa kapanınca sohbete dönülür. Üstte bir profil açıksa o kapanana kadar beklenir.
  const focused = useIsFocused();
  const back = gone && pair.current && !leaving.current && focused;
  useEffect(() => { if (back) goBack(); }, [back]);
  if (gone) return leaving.current || pair.current ? null : <Redirect href="/odalar" />;
  pair.current = room.pair;

  // İki kişilik masanın sahibi yoktur, ikisi eşittir.
  const isOwner = room.ownerId === me.id && !room.pair;
  const other = matches?.find((m) => m.table?.roomId === room.id)?.person.name ?? roomName(room, me.id);
  const talk = room.talk;
  const muted = room.seats.find((s) => s.userId === me.id)?.muted ?? false;
  const micOn = mics.includes(me.id);
  const camOn = !!cams[me.id];
  const wall = typing ? 150 : Math.min(height * 0.5, 470);
  const free = room.capacity - room.seats.length;
  const status = { off: 'Bağlanıyor', connecting: 'Bağlanıyor', reconnecting: 'Yeniden bağlanıyor', failed: 'Ses koptu', connected: null }[voice];

  const exit = async () => {
    leaving.current = true;
    goBack('/odalar');
    await leave();
  };
  const toggleCam = () => {
    if (camOn || warned.current) return void setCam(!camOn);
    sheet({
      title: 'Kameran açılsın mı?', text: 'Masadaki herkes seni görür. İstediğin an kapatabilirsin.',
      actions: [{ label: 'Kameramı aç', icon: Video, onPress: () => { warned.current = true; void setCam(true); } }],
    });
  };
  const menu = () => sheet({
    title: room.pair ? other : room.title,
    text: room.pair ? 'Biriniz kalkınca masa kapanır.' : `${labelOf(DISTRICTS, room.district)}, ${closesIn(room.closesAt)}`,
    actions: [
      { label: 'Masadan kalk', icon: LogOut, onPress: exit },
      ...(isOwner ? [{
        label: 'Odayı kapat', icon: DoorClosed, danger: true,
        onPress: () => sheet({ title: 'Oda herkes için kapansın mı?', text: 'Masadaki herkes kalkar, oda listeden silinir.', actions: [{ label: 'Odayı kapat', danger: true, onPress: () => attempt(() => api.closeRoom(room.id)) }] }),
      }] : []),
    ],
  });

  const openSeat = (seat: Seat) => {
    if (seat.userId === me.id) return router.push(`/kisi/${me.id}`);
    const liked = room.likedIds.includes(seat.userId);
    const matched = matches?.some((m) => m.person.id === seat.userId);
    const act = (work: () => Promise<unknown>) => attempt(async () => { await work(); await refresh(); });
    sheet({
      header: (
        <View style={styles.seatHeader}>
          <Avatar url={seat.photo} name={seat.name} size={64} />
          <View style={{ flex: 1 }}>
            <Txt v="heading">{seat.name}, {seat.age}</Txt>
            <Txt v="small" c={color.muted}>{matched ? 'Eşleştiniz. Mesajlardan yazabilirsin.' : liked ? 'Beğendin. O da seni beğenirse eşleşirsiniz.' : 'Beğenirsen yalnızca karşılıklıysa öğrenir.'}</Txt>
          </View>
        </View>
      ),
      actions: [
        ...(liked || matched ? [] : [{ label: 'Gizlice beğen', icon: Heart, danger: true, onPress: () => act(async () => {
          const { match } = await api.likeInRoom(room.id, seat.userId);
          if (!match) toast(`${seat.name} bunu görmedi. O da seni beğenirse haber veririz.`);
        }) }]),
        { label: 'Profili gör', icon: User, onPress: () => router.push(`/kisi/${seat.userId}?oda=${room.id}`) },
        ...(isOwner ? [
          { label: seat.muted ? 'Konuşmasına izin ver' : cams[seat.userId] ? 'Sustur ve kamerasını kapat' : 'Sustur', icon: seat.muted ? Mic : MicOff, onPress: () => act(() => api.muteMember(room.id, seat.userId, !seat.muted)) },
          { label: 'Masadan çıkar', icon: UserX, onPress: () => sheet({ title: `${seat.name} masadan çıkarılsın mı?`, text: 'Bu odaya yeniden giremez.', actions: [{ label: 'Masadan çıkar', danger: true, onPress: () => act(() => api.removeMember(room.id, seat.userId)) }] }) },
        ] : []),
        ...safety({ id: seat.userId, name: seat.name }, () => void refresh(), room.id),
      ],
    });
  };
  const request = room.requests[0];
  const answer = (accept: boolean) => attempt(async () => { await api.answerRequest(room.id, request!.userId, accept); await refresh(); });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.ground }} behavior="padding">
      <View style={[styles.header, { paddingTop: top + 4 }]}>
        <IconButton icon={ChevronDown} label="Küçült, sohbet sürsün" tint={color.ink} onPress={() => goBack('/odalar')} />
        <View style={{ flex: 1 }}>
          <Txt v="label" c={color.ink} numberOfLines={1}>{room.pair ? other : room.title}</Txt>
          <Txt v="small" c={color.muted} numberOfLines={1}>{talk
            ? status ?? (!talk.started ? 'Gelmesi bekleniyor' : `${countdown(room.closesAt, now)} kaldı`)
            : `${status ?? (free ? `${free} yer boş` : 'Masa dolu')}, ${closesIn(room.closesAt)}`}</Txt>
        </View>
        <IconButton icon={Ellipsis} label="Oda seçenekleri" tint={color.ink} onPress={menu} />
      </View>
      <Wall seats={room.pair ? room.seats.map((s) => ({ ...s, isOwner: false })) : room.seats} cams={cams} myId={me.id} speaking={speaking} mics={mics} likedIds={room.likedIds} height={wall} oneRow={typing} onSeat={openSeat} onFlip={() => void flipCam()} />

      {request && (
        <View style={styles.request}>
          <Avatar url={request.photo} name={request.name} size={46} />
          <View style={{ flex: 1 }}>
            <Txt v="label" onPress={() => router.push(`/kisi/${request.userId}?oda=${room.id}`)}>{request.name}, {request.age}</Txt>
            <Txt v="small" c={color.muted}>Masaya oturmak istiyor{room.requests.length > 1 ? ` (+${room.requests.length - 1})` : ''}</Txt>
          </View>
          <Button compact kind="quiet" title="Geç" onPress={() => answer(false)} />
          <Button compact title="Kabul et" onPress={() => answer(true)} />
        </View>
      )}

      {talk && !talk.extended && !typing && (
        <View style={styles.talk}>
          <Txt c={color.muted} style={{ flex: 1 }}>
            {!talk.started ? `${other} oturunca ${PAIR_TABLE.minutes} dakika başlar.` : talk.wants ? `Bunu ${other} görmedi. O da isterse süre uzar.` : 'Süre dolunca masa kapanır. İkiniz de isterseniz sürer.'}
          </Txt>
          {talk.started && !talk.wants && <Button compact title="Devam edelim" onPress={() => attempt(async () => { await api.continueTalk(room.id); await refresh(); })} />}
        </View>
      )}

      <FlatList
        inverted style={{ flex: 1 }} data={[...room.messages].reverse()} keyExtractor={(m) => String(m.id)} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 14, gap: 9 }}
        renderItem={({ item: m }) => (m.senderId
          ? <Txt c={color.ink}><Txt v="strong" c={color.ink}>{m.senderId === me.id ? 'Sen' : m.senderName}</Txt>{'  '}{m.body}</Txt>
          : <Txt v="small" c={color.muted}>{m.body}</Txt>)}
      />

      <View style={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: typing ? 10 : bottom + 12, gap: 12 }}>
        <Composer live value={draft} onChange={setDraft} placeholder={room.pair ? `${other} için yaz` : 'Masaya yaz'}
          onSend={async (text) => !!(await attempt(() => api.sendRoomMessage(room.id, text)))} />
        {!typing && (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <RoundButton icon={LogOut} label="Masadan kalk" kind="quiet" size={56} onPress={exit} />
            {voice === 'failed'
              ? <Button style={{ flex: 1 }} kind="quiet" icon={RefreshCw} title="Sese yeniden bağlan" onPress={reconnectVoice} />
              : muted
                ? <Button style={{ flex: 1 }} kind="quiet" icon={MicOff} title="Oda sahibi seni susturdu" disabled onPress={() => {}} />
                : <Button style={{ flex: 1 }} kind={micOn ? 'live' : 'primary'} icon={micOn ? Mic : MicOff} title={micOn ? 'Mikrofonun açık' : 'Mikrofonu aç'} busy={micBusy} disabled={voice !== 'connected'} onPress={() => void setMic(!micOn)} />}
            {!muted && voice !== 'failed' && (
              <RoundButton icon={camOn ? Video : VideoOff} label={camOn ? 'Kamerayı kapat' : 'Kamerayı aç'} kind={camOn ? 'live' : 'quiet'} size={56} selected={camOn} disabled={camBusy || voice !== 'connected'} onPress={toggleCam} />
            )}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  seatHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8, paddingBottom: 14 },
  talk: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingTop: 14 },
  request: { marginHorizontal: 14, marginVertical: 4, padding: 12, paddingBottom: 10, borderRadius: radius.m, backgroundColor: color.card, flexDirection: 'row', alignItems: 'center', gap: 10 },
}));
