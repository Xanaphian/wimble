import type { Candidate, SwipeKind } from '@wimble/shared';
import { ChevronUp, Heart, Star, X } from '@/ui/icons';
import { useImperativeHandle, useState, type Ref } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { labelOf, PROMPTS } from '@wimble/shared';
import { haptic } from '@/ui/haptics';
import { Photo } from '@/ui/Photo';
import { color, radius } from '@/ui/theme';
import { Txt } from '@/ui/Txt';
import { Facts } from './ProfileView';

export type SwipeHandle = { fling: (kind: SwipeKind) => void };

/** Kartın yüzü. Fotoğraf değiştikçe alttaki söz de değişir. */
export function CardFace({ person, onOpen, interactive }: { person: Candidate; onOpen?: () => void; interactive?: boolean }) {
  const [index, setIndex] = useState(0);
  const count = person.photos.length;
  const prompt = person.prompts[index - 1];
  const move = (by: number) => {
    const next = Math.max(0, Math.min(count - 1, index + by));
    if (next !== index) haptic.select();
    setIndex(next);
  };
  return (
    <View style={styles.card}>
      <View style={{ flex: 1 }}>
        <Photo url={person.photos[index]?.url ?? null} name={person.name} style={{ flex: 1 }} />
        {interactive && (
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Önceki fotoğraf" style={{ flex: 1 }} onPress={() => move(-1)} />
            <Pressable accessibilityRole="button" accessibilityLabel="Sonraki fotoğraf" style={{ flex: 1 }} onPress={() => move(1)} />
          </View>
        )}
        {count > 1 && (
          <View style={styles.bars} pointerEvents="none">
            {person.photos.map((p, i) => <View key={p.id} style={[styles.bar, i === index && { backgroundColor: '#fff' }]} />)}
          </View>
        )}
        {person.superLikedYou && (
          <View style={styles.super} pointerEvents="none">
            <Star size={15} color={color.ink} fill={color.ink} />
            <Txt v="tiny">Seni süper beğendi</Txt>
          </View>
        )}
      </View>
      <Pressable onPress={onOpen} disabled={!interactive} accessibilityRole="button" accessibilityLabel={`${person.name}, ${person.age}. Profilin tamamını aç`} style={styles.panel}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Txt v="title" numberOfLines={1} style={{ flex: 1 }}>{person.name}, {person.age}</Txt>
          <View style={styles.open}><ChevronUp size={22} color={color.cherry} strokeWidth={2.6} /></View>
        </View>
        <Facts person={person} km={person.distanceKm} />
        <Txt numberOfLines={2} style={{ minHeight: 46 }}>
          {prompt ? <><Txt v="strong" c={color.cherry}>{labelOf(PROMPTS, prompt.id)}: </Txt>{prompt.answer}</> : person.bio}
        </Txt>
      </Pressable>
    </View>
  );
}

export function SwipeCard({ person, ref, progress, onSwiped, onOpen }: {
  person: Candidate; ref: Ref<SwipeHandle>; progress: SharedValue<number>; onSwiped: (person: Candidate, kind: SwipeKind) => void; onOpen: () => void;
}) {
  const width = Math.min(useWindowDimensions().width, 480);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const threshold = width * 0.28;

  const fling = (kind: SwipeKind) => {
    'worklet';
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onSwiped, person, kind);
    };
    progress.set(withTiming(1, { duration: 240 }));
    if (kind === 'super') y.set(withTiming(-900, { duration: 280 }, done));
    else x.set(withTiming((kind === 'like' ? 1.5 : -1.5) * width, { duration: 260 }, done));
  };
  useImperativeHandle(ref, () => ({ fling }));

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .onUpdate((e) => {
      x.set(e.translationX);
      y.set(e.translationY * 0.35);
      progress.set(Math.min(1, Math.abs(e.translationX) / width));
    })
    .onEnd((e) => {
      const flung = Math.abs(e.velocityX) > 900 && Math.sign(e.velocityX) === Math.sign(e.translationX);
      if (Math.abs(e.translationX) > threshold || flung) {
        scheduleOnRN(haptic.press);
        fling(e.translationX > 0 ? 'like' : 'pass');
      } else {
        x.set(withSpring(0, { damping: 15, stiffness: 180 }));
        y.set(withSpring(0, { damping: 15, stiffness: 180 }));
        progress.set(withTiming(0));
      }
    });

  const card = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { rotate: `${interpolate(x.get(), [-width, width], [-13, 13])}deg` }],
  }));
  const like = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [15, threshold], [0, 1], 'clamp'), transform: [{ scale: interpolate(x.get(), [15, threshold], [0.4, 1], 'clamp') }] }));
  const pass = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [-threshold, -15], [1, 0], 'clamp'), transform: [{ scale: interpolate(x.get(), [-threshold, -15], [1, 0.4], 'clamp') }] }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[StyleSheet.absoluteFill, card]}>
        <CardFace person={person} interactive onOpen={onOpen} />
        <Animated.View pointerEvents="none" style={[styles.stamp, { left: 22, backgroundColor: color.cherry }, like]}><Heart size={46} color="#fff" fill="#fff" /></Animated.View>
        <Animated.View pointerEvents="none" style={[styles.stamp, { right: 22, backgroundColor: '#fff' }, pass]}><X size={50} color={color.ink} strokeWidth={3} /></Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** Alttaki kart, üstteki uzaklaştıkça öne gelir. */
export function NextCard({ person, progress }: { person: Candidate; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(progress.get(), [0, 1], [0.94, 1]) }, { translateY: interpolate(progress.get(), [0, 1], [14, 0]) }] }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}><CardFace person={person} /></Animated.View>;
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: radius.l, overflow: 'hidden', backgroundColor: color.card, borderWidth: 2, borderColor: color.line },
  bars: { position: 'absolute', top: 12, left: 14, right: 14, flexDirection: 'row', gap: 5 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(42,10,24,0.35)' },
  super: { position: 'absolute', left: 14, bottom: 14, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: color.gold, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill },
  panel: { padding: 18, paddingTop: 14, gap: 6, backgroundColor: color.card },
  open: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.cherrySoft, alignItems: 'center', justifyContent: 'center' },
  stamp: { position: 'absolute', top: 40, width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center' },
});
