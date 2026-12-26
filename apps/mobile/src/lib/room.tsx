import type { RoomDetail, RoomSummary } from '@wimble/shared';
import { router } from 'expo-router';
import { AppState, Platform } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useOverlay } from '@/ui/Overlay';
import { api, errorText, isDemo } from './api';
import { useLive, useSession } from './session';
import type { Cam, VoiceConnection, VoiceHandlers, VoiceStatus } from './voice';

type RoomSession = {
  room: RoomDetail | null;
  voice: VoiceStatus;
  speaking: Record<string, number>;
  mics: string[];
  micBusy: boolean;
  /** Kamerası açık olanlar ve görüntüleri. */
  cams: Record<string, Cam>;
  camBusy: boolean;
  /** 'in' ise odaya girildi, 'pending' ise sahibin onayı bekleniyor. */
  enter: (roomId: string) => Promise<'in' | 'pending' | null>;
  leave: () => Promise<void>;
  setMic: (on: boolean) => Promise<void>;
  setCam: (on: boolean) => Promise<void>;
  flipCam: () => Promise<void>;
  reconnectVoice: () => void;
  refresh: () => Promise<void>;
};
/** İki kişilik masanın adı karşıdaki kişidir. */
export const roomName = (room: RoomSummary, myId: string) =>
  room.pair ? room.seats.find((s) => s.userId !== myId)?.name ?? room.title : room.title;

const Context = createContext<RoomSession | null>(null);
export function useRoom() {
  const value = useContext(Context);
  if (!value) throw new Error('RoomProvider eksik');
  return value;
}

const startVoice = async (roomId: string, on: VoiceHandlers): Promise<VoiceConnection> => {
  if (isDemo) return (require('@/demo/voice') as typeof import('@/demo/voice')).demoVoice(roomId, on);
  const [{ connectVoice }, grant] = await Promise.all([import('./voice'), api.voice(roomId)]);
  return connectVoice(grant, on);
};

/** Masadaki yerin ekranlardan bağımsız yaşar: başka sekmeye geçince ses kesilmez. */
export function RoomProvider({ children }: { children: ReactNode }) {
  const { me, status } = useSession();
  const { toast, clearToast } = useOverlay();
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [voice, setVoice] = useState<VoiceStatus>('off');
  const [speaking, setSpeaking] = useState<Record<string, number>>({});
  const [mics, setMics] = useState<string[]>([]);
  const [micBusy, setMicBusy] = useState(false);
  const [cams, setCams] = useState<Record<string, Cam>>({});
  const [camBusy, setCamBusy] = useState(false);
  const currentId = useRef<string | null>(null);
  const pair = useRef(false);
  const connection = useRef<VoiceConnection | null>(null);
  // Her bağlanma denemesi numaralıdır; geç biten eski deneme yenisini bozamaz.
  const attempt = useRef(0);

  const stopVoice = useCallback(() => {
    attempt.current++;
    void connection.current?.disconnect().catch(() => {});
    connection.current = null;
    setVoice('off');
    setSpeaking({});
    setMics([]);
    setCams({});
  }, []);
  const clear = useCallback(() => {
    currentId.current = null;
    pair.current = false;
    setRoom(null);
    stopVoice();
  }, [stopVoice]);

  const connect = useCallback(async (roomId: string) => {
    stopVoice();
    const turn = attempt.current;
    const mine = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A) => { if (turn === attempt.current) fn(...args); };
    setVoice('connecting');
    try {
      const next = await startVoice(roomId, { status: mine(setVoice), speaking: mine(setSpeaking), mics: mine(setMics), cams: mine(setCams) });
      if (turn !== attempt.current) return void next.disconnect();
      connection.current = next;
      setVoice('connected');
    } catch {
      if (turn === attempt.current) setVoice('failed');
    }
  }, [stopVoice]);

  const loads = useRef(0);
  const load = useCallback(async (roomId: string) => {
    const turn = ++loads.current;
    const next = await api.room(roomId);
    if (currentId.current !== roomId || turn !== loads.current) return;
    pair.current = next.pair;
    // Yanıt yoldayken gelen mesajlar listede olmayabilir, elde olanlarla birleştirilir.
    setRoom((old) => ({
      ...next,
      messages: old?.id === roomId ? [...new Map([...old.messages, ...next.messages].map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id) : next.messages,
    }));
  }, []);

  const entering = useRef(0);
  const enter = useCallback<RoomSession['enter']>(async (roomId) => {
    if (currentId.current === roomId) return 'in';
    const turn = ++entering.current;
    try {
      const { status: result } = await api.joinRoom(roomId);
      if (result === 'pending') return 'pending';
      // Bu arada başka bir masaya oturulduysa ya da çıkış yapıldıysa orası geçerlidir.
      if (turn !== entering.current) return null;
      clear();
      currentId.current = roomId;
      // "Yerin hazır, otur" bildirimi oturduktan sonra ekranı örtmesin.
      clearToast();
      await load(roomId);
      void connect(roomId);
      return 'in';
    } catch (error) {
      // Sunucuda oturduk ama oda açılamadı: sandalye boşuna dolu kalmasın.
      if (currentId.current === roomId) {
        clear();
        void api.leaveRoom(roomId).catch(() => {});
      }
      toast(errorText(error));
      return null;
    }
  }, [clear, clearToast, connect, load, toast]);

  const refresh = useCallback(async () => {
    const id = currentId.current;
    if (!id) return;
    try {
      await load(id);
    } catch (error) {
      // 403: sunucu artık masada olmadığımızı söylüyor. Bağlantı hatasında yerimiz durur.
      if ((error as { status?: number }).status !== 403 || currentId.current !== id) return;
      clear();
      toast('Bağlantın koptu, masadaki yerin boşaldı.');
    }
  }, [clear, load, toast]);

  useLive((event) => {
    if (event.type === 'ready') void refresh();
    if (event.type === 'room' && event.roomId === currentId.current) void refresh();
    if (event.type === 'room_message' && event.message.roomId === currentId.current) {
      setRoom((r) => (r && !r.messages.some((m) => m.id === event.message.id) ? { ...r, messages: [...r.messages, event.message] } : r));
    }
    if (event.type === 'room_accepted') {
      toast({
        text: `“${event.title}” masasında yerin hazır.`,
        action: { label: 'Otur', onPress: () => void enter(event.roomId).then((r) => r === 'in' && router.push(`/oda/${event.roomId}`)) },
      });
    }
    if (event.type === 'pair' && event.roomId && event.from && event.roomId !== currentId.current) {
      const { roomId, from } = event;
      toast({ text: `${from} seninle sesli konuşmak istiyor.`, action: { label: 'Otur', onPress: () => void enter(roomId).then((r) => r === 'in' && router.push(`/oda/${roomId}`)) } });
    }
    if (event.type === 'room_left') {
      if (event.reason === 'denied') toast('Oda sahibi bu kez isteğini kabul etmedi.');
      if (event.roomId !== currentId.current) return;
      const talked = pair.current;
      clear();
      if (event.reason === 'closed') toast(talked ? 'Görüşme bitti.' : 'Oda kapandı.');
      if (event.reason === 'removed') toast('Oda sahibi seni masadan çıkardı.');
    }
  });

  // Uygulama yeniden açıldıysa ve sunucuda yerimiz duruyorsa masaya geri otur.
  const signedIn = status === 'in';
  const myId = me?.id;
  useEffect(() => {
    if (!signedIn) {
      entering.current++;
      return clear();
    }
    let cancelled = false;
    api.rooms()
      .then((rooms) => {
        const mine = rooms.find((r) => r.seats.some((s) => s.userId === myId));
        if (mine && !cancelled && !currentId.current) void enter(mine.id);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [signedIn, myId, clear, enter]);

  const setCam = useCallback(async (on: boolean) => {
    if (!connection.current) return;
    setCamBusy(true);
    try {
      await connection.current.setCam(on);
    } catch (error) {
      const denied = (error as Error).name === 'NotAllowedError';
      toast(denied ? 'Kamera izni kapalı. Telefonunun ayarlarından Wimble için aç.' : on ? 'Kamera açılamadı. Yeniden dene.' : 'Kamera kapatılamadı. Yeniden dene.');
    } finally {
      setCamBusy(false);
    }
  }, [toast]);

  // Uygulama arkadayken ya da oda sahibi susturunca kamera kendiliğinden kapanır.
  const camOn = !!myId && !!cams[myId];
  const silenced = room?.seats.find((s) => s.userId === myId)?.muted ?? false;
  useEffect(() => {
    if (!camOn) return;
    if (silenced) return void setCam(false);
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => { if (state === 'background') void setCam(false); });
    return () => sub.remove();
  }, [camOn, silenced, setCam]);

  const value = useMemo<RoomSession>(() => ({
    room, voice, speaking, mics, micBusy, cams, camBusy, enter, refresh, setCam,
    flipCam: async () => { await connection.current?.flipCam().catch(() => toast('Öteki kameraya geçilemedi.')); },
    leave: async () => {
      const id = currentId.current;
      clear();
      if (id) await api.leaveRoom(id).catch((e) => toast(errorText(e)));
    },
    setMic: async (on) => {
      if (!connection.current) return;
      setMicBusy(true);
      try {
        await connection.current.setMic(on);
      } catch (error) {
        const denied = (error as Error).name === 'NotAllowedError';
        toast(denied ? 'Mikrofon izni kapalı. Telefonunun ayarlarından Wimble için aç.' : 'Mikrofon açılamadı. Yeniden dene.');
      } finally {
        setMicBusy(false);
      }
    },
    reconnectVoice: () => { if (currentId.current) void connect(currentId.current); },
  }), [room, voice, speaking, mics, micBusy, cams, camBusy, setCam, enter, refresh, clear, connect, toast]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
