import { DISTRICTS, labelOf, ROOM_TOPICS, type Seat } from '@wimble/shared';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ChevronDown, DoorClosed, Ellipsis, Heart, LogOut, Mic, MicOff, RefreshCw, User, UserX, Video, VideoOff } from '@/ui/icons';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stage } from '@/features/Stage';
import { Table } from '@/features/Table';
import { useSafety } from '@/features/useSafety';
import { api } from '@/lib/api';
import { closesIn } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useRoom } from '@/lib/room';
import { useMe } from '@/lib/session';
import { Ambient } from '@/ui/Ambient';
import { Button, IconButton, RoundButton } from '@/ui/Button';
import { Composer } from '@/ui/Composer';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Avatar } from '@/ui/Photo';
import { goBack } from '@/ui/Screen';
import { alpha, color, radius, themed } from '@/ui/theme';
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
  const { width, height } = useWindowDimensions();
  const typing = useKeyboardOpen();
  const [draft, setDraft] = useState('');
  const leaving = useRef(false);
  const warned = useRef(false);

  if (!room || room.id !== id) return leaving.current ? null : <Redirect href="/odalar" />;

  const isOwner = room.ownerId === me.id;
  const muted = room.seats.find((s) => s.userId === me.id)?.muted ?? false;
  const micOn = mics.includes(me.id);
  const camOn = !!cams[me.id];
  const filming = Object.keys(cams).length > 0;
  const size = Math.min(width - 28, 372, height * 0.44);
  const status = { off: 'Bağlanıyor', connecting: 'Bağlanıyor', reconnecting: 'Yeniden bağlanıyor', failed: 'Ses koptu', connected: null }[voice];

  const exit = async () => {
    leaving.current = true;
    goBack();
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
    title: room.title,
    text: `${labelOf(DISTRICTS, room.district)}, ${closesIn(room.closesAt)}`,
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
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Ambient />
      <View style={[styles.header, { paddingTop: top + 6 }]}>
        <IconButton icon={ChevronDown} label="Küçült, sohbet sürsün" tint={color.ink} onPress={goBack} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Txt v="label" c={color.ink} numberOfLines={1}>{room.title}</Txt>
          <Txt v="small" c={color.muted}>{labelOf(ROOM_TOPICS, room.topic)}, {room.seats.length} kişi</Txt>
        </View>
        <IconButton icon={Ellipsis} label="Oda seçenekleri" tint={color.ink} onPress={menu} />
      </View>

      {!typing && filming && (
        <Stage seats={room.seats} cams={cams} myId={me.id} speaking={speaking} mics={mics} width={Math.min(width - 28, 480)} height={Math.min(height * 0.5, 440)} onSeat={openSeat} onFlip={() => void flipCam()} />
      )}
      {!typing && !filming && (
        <Table seats={room.seats} capacity={room.capacity} myId={me.id} speaking={speaking} mics={mics} likedIds={room.likedIds} size={size} status={status}
          onSeat={openSeat} onEmptySeat={() => toast(room.entry === 'open' ? 'Bu sandalye boş. Odayı listede gören herkes oturabilir.' : 'Bu sandalye boş. Girmek isteyenler önce oda sahibine sorar.')} />
      )}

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

      <FlatList
        inverted style={{ flex: 1 }} data={[...room.messages].reverse()} keyExtractor={(m) => String(m.id)} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 8, gap: 8 }}
        renderItem={({ item: m }) => (m.senderId
          ? (
            <View style={styles.line}>
              <Avatar url={room.seats.find((s) => s.userId === m.senderId)?.photo ?? null} name={m.senderName} size={32} />
              <View style={[styles.said, m.senderId === me.id && { backgroundColor: alpha(color.accent, 0.24) }]}>
                <Txt v="tiny" c={m.senderId === me.id ? color.accent : color.muted}>{m.senderId === me.id ? 'Sen' : m.senderName}</Txt>
                <Txt c={color.ink}>{m.body}</Txt>
              </View>
            </View>
          )
          : <Txt v="small" center c={color.muted} style={{ paddingVertical: 4 }}>{m.body}</Txt>)}
      />

      <View style={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: typing ? 10 : bottom + 12, gap: 12 }}>
        <Composer live value={draft} onChange={setDraft} placeholder="Masaya yaz"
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingBottom: 8 },
  seatHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8, paddingBottom: 14 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  said: { flexShrink: 1, backgroundColor: alpha(color.raised, 0.7), borderRadius: 18, borderBottomLeftRadius: 5, paddingHorizontal: 13, paddingVertical: 7 },
  request: { marginHorizontal: 14, marginVertical: 4, padding: 12, paddingBottom: 10, borderRadius: radius.m, backgroundColor: color.card, flexDirection: 'row', alignItems: 'center', gap: 10 },
}));
