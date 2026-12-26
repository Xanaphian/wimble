import type { VoiceIntro as Intro } from '@wimble/shared';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { listen, stopListening, useListening } from '@/lib/listen';
import { useRoom } from '@/lib/room';
import { Dial } from '@/ui/Dial';
import { useOverlay } from '@/ui/Overlay';
import { useTone } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

/** Bir sesli tanıtımı çalıp durdurur. Ekrandan çıkınca ya da masaya oturunca ses kesilir. */
export function useIntro(intro: Intro | null) {
  const { toast } = useOverlay();
  const { room } = useRoom();
  const focused = useIsFocused();
  const url = intro?.url;
  const now = useListening(url);
  const seated = !!room;
  useEffect(() => {
    if (!url) return;
    if (!focused || seated) stopListening(url);
    return () => stopListening(url);
  }, [url, focused, seated]);
  const toggle = () => {
    if (!url) return;
    if (now) return stopListening(url);
    // Tanıtım hoparlörden çalar; açık mikrofon onu masadakilere de duyururdu.
    if (seated) return toast('Masadayken sesli tanıtım çalmaz. Dinlemek için önce masadan kalk.');
    void listen(url).then((end) => { if (end === 'failed') toast('Ses açılamadı. İnternetini kontrol edip yeniden dene.'); });
  };
  const mark = !now ? 'play' as const : now.state === 'loading' ? 'busy' as const : 'pause' as const;
  return { toggle, mark, progress: now && intro ? now.time / intro.seconds : 0, left: now && intro ? Math.max(0, Math.ceil(intro.seconds - now.time)) : null };
}

/** Kavisin tepesindeki düğme: sesli tanıtımı oynatır, çevresindeki kadranın çentikleri dinledikçe dolar. Ses yoksa profili açar. */
export function VoiceIntro({ name, intro, onOpen }: { name: string; intro: Intro | null; onOpen?: () => void }) {
  const { toggle, mark, progress } = useIntro(intro);
  if (!intro) return <Dial mark="open" label={`${name}, profili aç`} onPress={() => onOpen?.()} />;
  return <Dial mark={mark} progress={progress} label={mark === 'play' ? `${name} kendini anlatıyor, dinle` : 'Sesi durdur'} onPress={toggle} />;
}

/** Profil sayfasındaki hâli: düğmenin yanında kimin konuştuğu ve süresi. */
export function VoiceIntroRow({ name, intro }: { name: string; intro: Intro }) {
  const tone = useTone();
  const { toggle, mark, progress, left } = useIntro(intro);
  return (
    <View style={styles.row}>
      <Dial size={72} mark={mark} progress={progress} label={mark === 'play' ? `${name} kendini anlatıyor, dinle` : 'Sesi durdur'} onPress={toggle} />
      <View style={{ flex: 1 }}>
        <Txt v="heading" c={tone.ink}>Kendi sesinden</Txt>
        <Txt v="small" c={tone.muted}>{left === null ? `${intro.seconds} saniye` : `${left} saniye kaldı`}</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 16 } });
