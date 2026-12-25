import type { MatchSummary } from '@wimble/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, errorText } from './api';
import { useLive, useSession } from './session';

type Inbox = {
  matches: MatchSummary[] | null;
  error: string | null;
  unread: number;
  refresh: () => Promise<void>;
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
  const [celebration, setCelebration] = useState<MatchSummary | null>(null);

  const refresh = useCallback(async () => {
    try {
      setMatches(await api.matches());
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    if (status === 'in') return void refresh();
    setMatches(null);
    setCelebration(null);
  }, [status, refresh]);
  useLive((event) => {
    if (event.type === 'match') setCelebration(event.match);
    if (['ready', 'match', 'unmatch', 'message'].includes(event.type)) void refresh();
  });

  const value = useMemo(() => ({
    matches, error, refresh, celebration,
    unread: matches?.filter((m) => m.unread > 0).length ?? 0,
    dismiss: () => setCelebration(null),
  }), [matches, error, refresh, celebration]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
