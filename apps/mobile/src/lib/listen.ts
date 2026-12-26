// Sesli tanıtımları çalan tek yer. Aynı anda bir ses çalar; yenisi başlayınca eskisi susar.
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { isDemo, photoUri } from './api';

type Now = { url: string; state: 'loading' | 'playing'; /** Kaçıncı saniyede. */ time: number };
type End = 'done' | 'stopped' | 'failed';

/** Ses bu sürede başlamazsa bağlantı yok sayılır. */
const START_WITHIN = 12_000;

let now: Now | null = null;
let halt: ((end: End) => void) | null = null;
const listeners = new Set<() => void>();
const put = (next: Now | null) => {
  now = next;
  listeners.forEach((l) => l());
};

/** Adres verilirse yalnızca o çalıyorsa susturur. */
export function stopListening(url?: string) {
  if (!url || now?.url === url) halt?.('stopped');
}

/** Bitince, susturulunca ya da açılamayınca döner. */
export function listen(url: string): Promise<End> {
  halt?.('stopped');
  return new Promise((resolve) => {
    let release = () => {};
    let over = false;
    const finish = (end: End) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      release();
      halt = null;
      put(null);
      resolve(end);
    };
    const timer = setTimeout(() => finish('failed'), START_WITHIN);
    const at = (time: number) => {
      if (over) return;
      clearTimeout(timer);
      put({ url, state: 'playing', time });
    };
    halt = finish;
    put({ url, state: 'loading', time: 0 });

    const demo = isDemo && (require('@/demo/speech') as typeof import('@/demo/speech')).lineOf(url);
    if (demo) {
      release = demo.speak(at, () => finish('done'));
      return;
    }
    const start = () => {
      if (over) return;
      const player = createAudioPlayer({ uri: photoUri(url) }, { updateInterval: 100 });
      let started = false;
      const watch = player.addListener('playbackStatusUpdate', (s) => {
        if (s.error) return finish('failed');
        if (s.didJustFinish) return finish('done');
        if (s.playing) {
          started = true;
          at(s.currentTime);
        } else if (started && player.paused && !s.isBuffering) finish('stopped'); // Telefon çaldı ya da uygulama arkaya geçti.
      });
      release = () => {
        watch.remove();
        // iPhone'da kısılan müzik ancak duraklatınca eski sesine döner.
        player.pause();
        player.remove();
      };
      player.play();
    };
    // Tarayıcı sesi ancak dokunuşla aynı anda başlatırsa çalar; orada ayarlanacak bir ses oturumu da yok.
    if (Platform.OS === 'web') start();
    else {
      // Sessize alınmış telefonda da duyulur, çünkü kişi dinlemek için dokundu. Arkadaki müzik kısılır.
      setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'duckOthers', shouldPlayInBackground: false }).then(start, () => finish('failed'));
    }
  });
}

/** Bu adres çalıyorsa durumu, çalmıyorsa null. */
export const useListening = (url: string | undefined): Now | null =>
  useSyncExternalStore((l) => { listeners.add(l); return () => void listeners.delete(l); }, () => (url && now?.url === url ? now : null), () => null);
