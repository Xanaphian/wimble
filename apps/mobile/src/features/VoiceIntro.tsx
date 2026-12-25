import { useEffect, useId, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { haptic } from '@/ui/haptics';
import { ChevronUp } from '@/ui/icons';
import { useGlass } from '@/lib/appearance';
import { Glass } from '@/ui/Glass';
import { alpha, isLight } from '@/ui/theme';
import { useTone } from '@/ui/tone';

const SIZE = 88;
const FACE = 62;
const TICKS = 72;
/** Kadran çentikleri, tepeden saat yönünde. Çeyreklerde uzun, aralarda kısa. */
const ticks = Array.from({ length: TICKS }, (_, i) => {
  const a = (i / TICKS) * 2 * Math.PI;
  const inner = FACE / 2 + 2.6;
  const outer = inner + (i % 18 === 0 ? 7.4 : i % 6 === 0 ? 5.8 : 4.4);
  const at = (r: number) => `${(SIZE / 2 + r * Math.sin(a)).toFixed(2)} ${(SIZE / 2 - r * Math.cos(a)).toFixed(2)}`;
  return `M${at(inner)}L${at(outer)}`;
});

/** Köşeleri yuvarlak, üstü daha parlak oynat ve durdur işaretleri. */
function Mark({ playing, from, to }: { playing: boolean; from: string; to: string }) {
  const id = `oynat${useId().replace(/\W/g, '')}`;
  const paint = `url(#${id})`;
  return (
    <Svg width={30} height={30} viewBox="0 0 30 30">
      <Defs><LinearGradient id={id} x1="0" y1="4" x2="0" y2="26" gradientUnits="userSpaceOnUse"><Stop offset="0.3" stopColor={from} /><Stop offset="1" stopColor={to} /></LinearGradient></Defs>
      {playing
        ? <Path d="M10.5 7V23M19.5 7V23" stroke={paint} strokeWidth={5} strokeLinecap="round" />
        : <Path d="M10 6.8V23.2L23.5 15Z" fill={paint} stroke={paint} strokeWidth={4.5} strokeLinejoin="round" />}
    </Svg>
  );
}

/** Kavisin tepesindeki düğme: sesli tanıtımı oynatır, çevresindeki kadranın çentikleri dinledikçe dolar. Ses yoksa profili açar. */
export function VoiceIntro({ name, seconds, onOpen }: { name: string; seconds?: number; onOpen?: () => void }) {
  const tone = useTone();
  const cam = useGlass();
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setTime((t) => t + 0.1), 100);
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    if (!seconds || time < seconds) return;
    setPlaying(false);
    setTime(0);
  }, [time, seconds]);
  const light = isLight();
  // Koyu temada renksiz cam. Açık temada düğmenin yarısı beyaz panelde durur, beyaz işaret okunsun diye yüzü boyanır.
  const face = light ? alpha(tone.accent, 0.82) : alpha(tone.accent, 0.14);
  const heard = seconds ? Math.round((time / seconds) * TICKS) : 0;
  const line = light ? tone.accent : '#FFFFFF';
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={!seconds ? `${name}, profili aç` : playing ? 'Sesi durdur' : `${name} kendini anlatıyor, dinle`}
      onPress={() => {
        haptic.tap();
        if (seconds) setPlaying(!playing);
        else onOpen?.();
      }}
      style={({ pressed }) => [styles.ring, { backgroundColor: cam ? 'transparent' : tone.card, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      {cam && <Glass radius={SIZE / 2} />}
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Path d={ticks.slice(heard).join('')} stroke={line} strokeOpacity={0.46} strokeWidth={1.3} strokeLinecap="round" />
        {heard > 0 && <Path d={ticks.slice(0, heard).join('')} stroke={line} strokeWidth={2} strokeLinecap="round" />}
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={(SIZE - 1.4) / 2} fill="none" stroke={line} strokeOpacity={cam ? 0 : 0.3} strokeWidth={1.4} />
      </Svg>
      <View style={[styles.face, { backgroundColor: cam ? 'transparent' : light ? tone.accent : tone.raised }]}>
        {cam && <Glass radius={FACE / 2} tint={face} />}
        {seconds ? <Mark playing={playing} from="#FFFFFF" to={light ? '#FFFFFF' : '#D5DAE3'} /> : <ChevronUp size={28} color="#FFFFFF" strokeWidth={2.6} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, alignItems: 'center', justifyContent: 'center' },
});
