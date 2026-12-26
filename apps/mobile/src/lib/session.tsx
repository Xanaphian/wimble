import type { Me, ServerEvent } from '@wimble/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, openLive, session } from './api';
import { tokenStore } from './storage';

type Status = 'loading' | 'offline' | 'out' | 'new' | 'closed' | 'in';
type Listener = (event: ServerEvent) => void;

type Session = {
  status: Status;
  me: Me | null;
  /** Oturum kapandıysa geç gelen yanıt yok sayılır. */
  setMe: (next: Me | ((me: Me) => Me)) => void;
  /** Profili sunucudan yeniden okur. */
  refreshMe: () => Promise<Me>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  retry: () => void;
  listen: (listener: Listener) => () => void;
};
const Context = createContext<Session | null>(null);

export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error('SessionProvider eksik');
  return value;
}
export function useMe(): Me {
  const { me } = useSession();
  if (!me) throw new Error('Oturum yok');
  return me;
}

export function useLive(listener: Listener) {
  const { listen } = useSession();
  const latest = useRef(listener);
  useEffect(() => { latest.current = listener; });
  useEffect(() => listen((e) => latest.current(e)), [listen]);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [me, put] = useState<Me | null>(null);
  const [status, setStatus] = useState<'loading' | 'offline' | 'ready'>('loading');
  const listeners = useRef(new Set<Listener>());

  // Her değişiklik sayılır: arada profil değiştiyse önceden istenmiş eski hâli üstüne yazılmaz.
  const version = useRef(0);

  const setMe = useCallback<Session['setMe']>((next) => {
    version.current++;
    put((old) => old && (typeof next === 'function' ? next(old) : next));
  }, []);
  const refreshMe = useCallback(async () => {
    for (;;) {
      const turn = version.current;
      const next = await api.me();
      if (turn !== version.current) continue;
      setMe(next);
      return next;
    }
  }, [setMe]);

  const start = useCallback(async (next: string) => {
    session.setToken(next);
    const mine = await api.me();
    version.current++;
    put(mine);
    setToken(next);
  }, []);
  const clear = useCallback(async () => {
    version.current++;
    session.setToken(null);
    setToken(null);
    put(null);
    await tokenStore.clear();
  }, []);

  const boot = useCallback(async () => {
    setStatus('loading');
    const saved = await tokenStore.get().catch(() => null);
    try {
      if (saved) await start(saved);
      setStatus('ready');
    } catch (error) {
      // 401 zaten oturumu kapattı; diğerleri bağlantı sorunudur, oturum korunur.
      setStatus((error as { status?: number }).status === 401 ? 'ready' : 'offline');
    }
  }, [start]);

  useEffect(() => {
    session.onSignedOut(() => void clear());
    void boot();
  }, [boot, clear]);

  const live = !!token && !!me?.onboarded;
  useEffect(() => {
    if (!live || !token) return;
    return openLive(token, {
      event: (e) => {
        // Hesap kapatıldı ya da geri açıldı; hangisi olduğu profilden okunur. Bağlantı yeniden
        // kurulunca da okunur: süper beğeni hakkı gün dönünce yenilenmiş olabilir.
        if (e.type === 'me' || e.type === 'ready') void refreshMe().catch(() => {});
        listeners.current.forEach((l) => l(e));
      },
      status: () => {},
    });
  }, [live, token, refreshMe]);

  const value = useMemo<Session>(() => ({
    status: status !== 'ready' ? status : !me ? 'out' : me.closed ? 'closed' : me.onboarded ? 'in' : 'new',
    me,
    setMe,
    refreshMe,
    signIn: async (next) => {
      await start(next);
      await tokenStore.set(next);
    },
    signOut: async () => {
      // Bağlantı yoksa çıkış beklemez; sunucudaki kayıt süresi dolunca silinir.
      const told = api.logout().catch(() => {});
      await Promise.race([told, new Promise((done) => setTimeout(done, 3000))]);
      await clear();
    },
    deleteAccount: async () => {
      await api.deleteAccount();
      await clear();
    },
    retry: () => void boot(),
    listen: (listener) => {
      listeners.current.add(listener);
      return () => void listeners.current.delete(listener);
    },
  }), [status, me, setMe, refreshMe, start, clear, boot]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
