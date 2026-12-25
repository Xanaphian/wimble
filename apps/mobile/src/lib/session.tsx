import type { Me, ServerEvent } from '@wimble/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, openLive, session } from './api';
import { tokenStore } from './storage';

type Status = 'loading' | 'offline' | 'out' | 'new' | 'closed' | 'in';
type Listener = (event: ServerEvent) => void;

type Session = {
  status: Status;
  me: Me | null;
  setMe: (me: Me) => void;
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
  const [me, setMe] = useState<Me | null>(null);
  const [status, setStatus] = useState<'loading' | 'offline' | 'ready'>('loading');
  const listeners = useRef(new Set<Listener>());

  const start = useCallback(async (next: string) => {
    session.setToken(next);
    setMe(await api.me());
    setToken(next);
  }, []);
  const clear = useCallback(async () => {
    session.setToken(null);
    setToken(null);
    setMe(null);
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
        // Hesap kapatıldı ya da geri açıldı; hangisi olduğu profilden okunur.
        if (e.type === 'me') void api.me().then(setMe, () => {});
        listeners.current.forEach((l) => l(e));
      },
      status: () => {},
    });
  }, [live, token]);

  const value = useMemo<Session>(() => ({
    status: status !== 'ready' ? status : !me ? 'out' : me.closed ? 'closed' : me.onboarded ? 'in' : 'new',
    me,
    setMe,
    signIn: async (next) => {
      await start(next);
      await tokenStore.set(next);
    },
    signOut: async () => {
      await api.logout().catch(() => {});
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
  }), [status, me, start, clear, boot]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
