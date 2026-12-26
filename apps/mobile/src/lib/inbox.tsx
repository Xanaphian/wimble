import type { Likes, MatchSummary } from '@wimble/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, errorText } from './api';
import { useLive, useSession } from './session';

type Inbox = {
  matches: MatchSummary[] | null;
  error: string | null;
  unread: number;
  refresh: () => Promise<void>;
  /** Seni beğenenler ve açma hakkın. */
  likes: Likes | null;
  likesError: string | null;
  refreshLikes: () => Promise<void>;
  setLikes: (update: (likes: Likes | null) => Likes | null) => void;
  /** Kutlama ekranında gösterilecek yeni eşleşme. */
  celebration: MatchSummary | null;
  dismiss: () => void;
};
const Context = createContext<Inbox | null>(null);
export function useInbox() {
  const value = useContext(Context);
  if (!value) throw new Error('InboxProvider eksik');
  return value;
}

export function InboxProvider({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const [matches, setMatches] = useState<MatchSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [likes, setLikes] = useState<Likes | null>(null);
  const [likesError, setLikesError] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<MatchSummary | null>(null);

  // Art arda gelen olaylarda istekler üst üste biner; yalnızca son istenenin yanıtı yazılır.
  const turn = useRef({ matches: 0, likes: 0 });

  const refresh = useCallback(async () => {
    const mine = ++turn.current.matches;
    try {
      const next = await api.matches();
      if (mine !== turn.current.matches) return;
      setMatches(next);
      setError(null);
    } catch (e) {
      if (mine === turn.current.matches) setError(errorText(e));
    }
  }, []);
  const refreshLikes = useCallback(async () => {
    const mine = ++turn.current.likes;
    try {
      const next = await api.likes();
      if (mine !== turn.current.likes) return;
      setLikes(next);
      setLikesError(null);
    } catch (e) {
      if (mine === turn.current.likes) setLikesError(errorText(e));
    }
  }, []);
  useEffect(() => {
    if (status === 'in') return void Promise.all([refresh(), refreshLikes()]);
    // Yoldaki yanıtlar çıkış yapılan hesaba aittir.
    turn.current.matches++;
    turn.current.likes++;
    setMatches(null);
    setLikes(null);
    setCelebration(null);
  }, [status, refresh, refreshLikes]);
  useLive((event) => {
    if (event.type === 'match') setCelebration(event.match);
    if (event.type === 'unmatch') setCelebration((c) => (c?.id === event.matchId ? null : c));
    if (['ready', 'match', 'unmatch', 'message', 'pair'].includes(event.type)) void refresh();
    if (['ready', 'match', 'liked', 'unmatch', 'me'].includes(event.type)) void refreshLikes();
  });

  const value = useMemo(() => ({
    matches, error, refresh, celebration, likes, likesError, refreshLikes, setLikes,
    unread: matches?.filter((m) => m.unread > 0).length ?? 0,
    dismiss: () => setCelebration(null),
  }), [matches, error, refresh, celebration, likes, likesError, refreshLikes]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
