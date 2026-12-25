import type { Candidate, SwipeKind } from '@wimble/shared';
import { ChevronUp, Heart, Mic, Star, X } from '@/ui/icons';
import { useImperativeHandle, useState, type Ref } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from '@/ui/haptics';
import { Photo } from '@/ui/Photo';
import { glass } from '@/ui/Button';
import { color, font, gutter, radius, toneOf } from '@/ui/theme';
import { Curve, ToneProvider } from '@/ui/tone';
import { Txt } from '@/ui/Txt';
import { placeOf } from './ProfileView';
import { VoiceIntro } from './VoiceIntro';

export type SwipeHandle = { fling: (kind: SwipeKind) => void };

/** Kartın alt kısmı ekrandaki düğmelerin arkasına uzanır; düğmelere kalan yükseklik. */
export const ACTIONS = 76;

/** Kartın yüzü: fotoğraf, kavis, kavisin tepesinde ses. Fotoğraf değişince ton aynı kalır. */
export function CardFace({ person, room, onOpen, onRoom, interactive }: { person: Candidate; room?: string; onOpen?: () => void; onRoom?: () => void; interactive?: boolean }) {
  const [index, setIndex] = useState(0);
  const { top } = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, 480);
  const tone = toneOf(person.photos[0]?.url);
  const count = person.photos.length;
  const move = (by: number) => {
    const next = Math.max(0, Math.min(count - 1, index + by));
    if (next !== index) haptic.select();
    setIndex(next);
  };
  return (
    <ToneProvider tone={tone}>
      <View style={[styles.card, { backgroundColor: tone.ground }]}>
        <Photo url={person.photos[index]?.url ?? null} name={person.name} style={styles.photo} />
        {interactive && (
          <View style={[StyleSheet.absoluteFill, { bottom: ACTIONS + 130, flexDirection: 'row' }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Önceki fotoğraf" style={{ flex: 1 }} onPress={() => move(-1)} />
            <Pressable accessibilityRole="button" accessibilityLabel="Sonraki fotoğraf" style={{ flex: 1 }} onPress={() => move(1)} />
          </View>
        )}
        <Curve width={width} height={ACTIONS + 256} depth={62} fade={124} tone={tone} />
        {count > 1 && (
          <View style={[styles.bars, { top: top + 8 }]} pointerEvents="none">
            {person.photos.map((p, i) => <View key={p.id} style={[styles.bar, i === index && { backgroundColor: '#fff' }]} />)}
          </View>
        )}
        <View style={[styles.tags, { top: top + 22 }]} pointerEvents="box-none">
          {room && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Şu an ${room} masasında, odalara git`} onPress={onRoom} style={styles.tag}>
              <Mic size={16} color="#fff" strokeWidth={2.6} /><Txt v="small" c="#fff">Şu an bir masada</Txt>
            </Pressable>
          )}
          {person.superLikedYou && <View style={styles.tag} pointerEvents="none"><Star size={15} color="#fff" fill="#fff" /><Txt v="small" c="#fff">Seni süper beğendi</Txt></View>}
        </View>
        <View style={styles.voice} pointerEvents="box-none"><VoiceIntro name={person.name} seconds={person.voiceSeconds} onOpen={onOpen} /></View>
        <Pressable onPress={onOpen} disabled={!interactive} accessibilityRole="button" accessibilityLabel={`${person.name}, ${person.age}. Profilin tamamını aç`} style={styles.name}>
          <Txt v="hero" numberOfLines={1} adjustsFontSizeToFit>{person.name} <Txt v="hero" style={{ fontFamily: font.body }}>{person.age}</Txt></Txt>
          <View style={styles.place}>
            <Txt v="strong" c={tone.muted} numberOfLines={1}>{placeOf(person, person.distanceKm)}</Txt>
            <ChevronUp size={18} color={tone.muted} strokeWidth={2.6} />
          </View>
        </Pressable>
      </View>
    </ToneProvider>
  );
}

export function SwipeCard({ person, room, ref, progress, onSwiped, onOpen, onRoom }: {
  person: Candidate; room?: string; onRoom: () => void; ref: Ref<SwipeHandle>; progress: SharedValue<number>; onSwiped: (person: Candidate, kind: SwipeKind) => void; onOpen: () => void;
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
        <CardFace person={person} room={room} interactive onOpen={onOpen} onRoom={onRoom} />
        <Animated.View pointerEvents="none" style={[styles.stamp, { left: 22, backgroundColor: color.heart }, like]}><Heart size={46} color="#fff" fill="#fff" /></Animated.View>
        <Animated.View pointerEvents="none" style={[styles.stamp, { right: 22, backgroundColor: color.ink }, pass]}><X size={50} color={color.onAccent} strokeWidth={3} /></Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** Alttaki kart, üstteki uzaklaştıkça öne gelir. */
export function NextCard({ person, room, progress }: { person: Candidate; room?: string; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(progress.get(), [0, 1], [0.94, 1]) }] }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}><CardFace person={person} room={room} /></Animated.View>;
}

const styles = StyleSheet.create({
  card: { flex: 1, overflow: 'hidden' },
  photo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: ACTIONS + 44 },
  bars: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 5 },
  bar: { flex: 1, height: 3.5, borderRadius: 2, backgroundColor: 'rgba(12,14,18,0.4)' },
  tags: { position: 'absolute', left: 16, right: 120, alignItems: 'flex-start', gap: 8 },
  tag: { height: 44, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: glass, paddingHorizontal: 15, borderRadius: radius.pill },
  voice: { position: 'absolute', left: 0, right: 0, bottom: ACTIONS + 87, alignItems: 'center' },
  name: { position: 'absolute', left: gutter, right: gutter, bottom: ACTIONS + 6, alignItems: 'center' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  stamp: { position: 'absolute', top: 130, width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center' },
});
