import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { haptic } from '@/ui/haptics';
import { ChevronUp, Pause, Play } from '@/ui/icons';
import { Halo, useTone } from '@/ui/tone';

const RING = 2 * Math.PI * 44;

/** Kavisin tepesindeki düğme: sesli tanıtımı oynatır, çevresindeki halka dinledikçe dolar. Ses yoksa profili açar. */
export function VoiceIntro({ name, seconds, onOpen }: { name: string; seconds?: number; onOpen?: () => void }) {
  const tone = useTone();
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
  const Icon = !seconds ? ChevronUp : playing ? Pause : Play;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={!seconds ? `${name}, profili aç` : playing ? 'Sesi durdur' : `${name} kendini anlatıyor, dinle`}
      onPress={() => {
        haptic.tap();
        if (seconds) setPlaying(!playing);
        else onOpen?.();
      }}
      style={({ pressed }) => [styles.ring, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      <Halo size={156} inner={100} tone={tone} />
      <Svg width={100} height={100} style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-90deg' }] }]}>
        <Circle cx={50} cy={50} r={44} fill="none" stroke={tone.line} strokeWidth={3} />
        {!!seconds && time > 0 && <Circle cx={50} cy={50} r={44} fill="none" stroke={tone.accent} strokeWidth={3} strokeLinecap="round" strokeDasharray={[(time / seconds) * RING, RING]} />}
      </Svg>
      <View style={[styles.face, { backgroundColor: tone.accent }]}>
        <Icon size={32} color={tone.onAccent} fill={seconds ? tone.onAccent : 'none'} strokeWidth={seconds ? 1.5 : 2.6} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: { width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center' },
  face: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
});
