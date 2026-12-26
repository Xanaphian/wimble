import type { NoticeTarget } from '@wimble/shared';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { api } from './api';
import { useInbox } from './inbox';
import { push, type PushState } from './push';
import { useRoom } from './room';
import { useSession } from './session';

let state: PushState = 'unknown';
/** Dokunulan bildirimin yeri; ekranlar kurulana kadar bekler. */
let tapped: NoticeTarget | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const put = (next: PushState) => {
  state = next;
  changed();
};
const tap = (next: NoticeTarget | null) => {
  tapped = next;
  changed();
};
const watch = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** Telefonun bildirim izni. */
export const usePushState = () => useSyncExternalStore(watch, () => state, () => state);

/** Sunucunun bu oturum için bildiği adres. `undefined`: henüz konuşulmadı. */
let known: string | null | undefined;
let account = 0;
let queue = Promise.resolve();

/** İzni okur, adresi sunucuya bildirir; izin geri alındıysa sildirir. Olmazsa uygulama yeniden öne gelince denenir. */
function sync(): Promise<void> {
  return (queue = queue.then(async () => {
    const mine = account;
    try {
      const next = await push.state();
      put(next);
      // Adres Expo'dan ağ üzerinden alınır; her öne gelişte değil, oturum başına bir kez.
      if (next === 'on' && known) return;
      const address = next === 'on' ? await push.address() : null;
      if (address === known) return;
      await api.saveDevice(address);
      // Bu arada başka bir hesapla girildiyse o oturum kendi kaydını yapar.
      if (mine === account) known = address;
    } catch {
      // Bağlantı yok ya da adres alınamadı.
    }
  }));
}

/** Telefonun kendi izin penceresini açar. */
export async function askForNotices(): Promise<PushState> {
  put(await push.ask());
  await sync();
  return state;
}

const place = (target: NoticeTarget): Href => {
  switch (target.to) {
    case 'chat': return `/sohbet/${target.id}`;
    // Masada oturmuyorsan bu ekran seni oda listesine götürür; kendiliğinden oturtmaz.
    case 'room': return `/oda/${target.id}`;
    case 'likes': return '/begenenler';
    case 'selfie': return '/selfie';
    case 'home': return '/';
  }
};

/** Sekmelerde çağrılır: oturum yeni açılırken sekmeler kurulmadan verilen adres kaybolur. */
export function useTappedNotice() {
  const target = useSyncExternalStore(watch, () => tapped, () => tapped);
  useEffect(() => {
    if (!target) return;
    tap(null);
    router.navigate(place(target));
  }, [target]);
}

/** Oturum boyunca telefonu bildirimlere bağlı tutar. */
export function useNotices() {
  const { status } = useSession();
  const { matches, unread, refresh } = useInbox();
  const { room } = useRoom();
  const signedIn = status === 'in';

  useEffect(() => push.onOpen(tap), []);
  // Oturum yoksa sonradan girecek kişi başkasının bildirimine gitmesin.
  useEffect(() => { if (status === 'out' || status === 'new' || status === 'closed') tap(null); }, [status]);
  const entered = useRef(false);
  useEffect(() => {
    if (signedIn) entered.current = true;
    if (status !== 'out' || !entered.current) return;
    entered.current = false;
    queue = queue.then(push.forget).catch(() => {});
  }, [status, signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    account++;
    known = undefined;
    void sync();
    const sub = AppState.addEventListener('change', (next) => { if (next === 'active') void sync(); });
    return () => sub.remove();
  }, [signedIn]);

  // Okunan sohbetin bildirimi durmasın. Liste arkadayken de yenilenebilir; o zaman hiçbirine dokunulmaz.
  const latest = useRef({ matches, unread });
  useEffect(() => { latest.current = { matches, unread }; });
  useEffect(() => {
    if (!signedIn) return;
    const tidy = () => {
      const { matches: list, unread: count } = latest.current;
      if (!list || AppState.currentState !== 'active') return;
      const waiting = new Set(list.filter((m) => m.unread > 0).map((m) => m.id));
      void push.tidy((t) => t.to === 'chat' && waiting.has(t.id), count).catch(() => {});
    };
    tidy();
    const sub = AppState.addEventListener('change', (next) => { if (next === 'active') void refresh().then(tidy); });
    return () => sub.remove();
  }, [signedIn, matches, unread, refresh]);

  const roomId = room?.id ?? null;
  useEffect(() => push.seatedAt(roomId), [roomId]);
}
