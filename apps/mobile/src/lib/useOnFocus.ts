import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

/**
 * Ekran her öne geldiğinde çalışır. expo-router'ın useFocusEffect'i, oturum açılınca
 * korumalı ekranlara geçildiği anda ilk odağı kaçırıyor; bu yüzden odak durumu izlenir.
 */
export function useOnFocus(work: () => void) {
  const focused = useIsFocused();
  useEffect(() => { if (focused) work(); }, [focused, work]);
}
