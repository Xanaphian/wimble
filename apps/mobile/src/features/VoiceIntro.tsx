import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { haptic } from '@/ui/haptics';
import { ChevronUp, Pause, Play } from '@/ui/icons';
import { useGlass } from '@/lib/appearance';
import { Glass } from '@/ui/Glass';
import { alpha } from '@/ui/theme';
import { useTone } from '@/ui/tone';

const RING = 2 * Math.PI * 33;

/** Kavisin tepesindeki düğme: sesli tanıtımı oynatır, çevresindeki halka dinledikçe dolar. Ses yoksa profili açar. */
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
  const Icon = !seconds ? ChevronUp : playing ? Pause : Play;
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
      {cam && <Glass radius={38} />}
      <Svg width={76} height={76} style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-90deg' }] }]}>
        <Circle cx={38} cy={38} r={33} fill="none" stroke={tone.line} strokeOpacity={cam ? 0 : 1} strokeWidth={2.5} />
        {!!seconds && time > 0 && <Circle cx={38} cy={38} r={33} fill="none" stroke={tone.accent} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={[(time / seconds) * RING, RING]} />}
      </Svg>
      <View style={[styles.face, { backgroundColor: cam ? 'transparent' : tone.accent }]}>
        {cam && <Glass radius={28} tint={alpha(tone.accent, 0.82)} />}
        <Icon size={25} color={tone.onAccent} fill={seconds ? tone.onAccent : 'none'} strokeWidth={seconds ? 1.5 : 2.6} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  face: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
