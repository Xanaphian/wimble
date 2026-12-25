import type { ServerEvent } from '@wimble/shared';
import { useCallback, useRef, useState } from 'react';
import { errorText } from './api';
import { useLive } from './session';
import { useOnFocus } from './useOnFocus';

/** Ekran öne gelince ve ilgili canlı olaylarda veriyi tazeler. */
export function useResource<T>(load: () => Promise<T>, refreshOn: ServerEvent['type'][] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loader = useRef(load);
  loader.current = load;
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const next = await loader.current();
      if (turn !== latest.current) return;
      setData(next);
      setError(null);
    } catch (e) {
      if (turn === latest.current) setError(errorText(e));
    }
  }, []);
  useOnFocus(refresh);
  // "ready" bağlantı yeniden kurulunca gelir: arada kaçan ne varsa tazelenir.
  useLive((e) => { if (e.type === 'ready' || refreshOn.includes(e.type)) void refresh(); });
  return { data, error, refresh, setData };
}
