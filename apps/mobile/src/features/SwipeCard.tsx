import type { Candidate, SwipeKind } from '@wimble/shared';
import { BadgeCheck, ChevronUp, Heart, Mic, Star, X } from '@/ui/icons';
import { useImperativeHandle, useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from '@/ui/haptics';
import { Photo } from '@/ui/Photo';
import { useGlass } from '@/lib/appearance';
import { glass, glassOverPhoto } from '@/ui/Button';
import { Glass } from '@/ui/Glass';
import { color, font, gutter, radius, toneOf, type Tone } from '@/ui/theme';
import { Curve, ToneProvider, TopShade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';
import { placeOf } from './ProfileView';
import { VoiceIntro } from './VoiceIntro';

export type SwipeHandle = { fling: (kind: SwipeKind) => void };

/** Kartın alt kısmı ekrandaki düğmelerin arkasına uzanır; düğmelere kalan yükseklik. */
export const ACTIONS = 64;

/** Kartın yüzü: fotoğraf, kavis, kavisin tepesinde ses. Fotoğraf değişince ton aynı kalır. */
export function CardFace({ person, room, onOpen, onRoom, interactive, lift = 0 }: { person: Candidate; /** Cam görünümde alt menünün yüksekliği. */ lift?: number; room?: string; onOpen?: () => void; onRoom?: () => void; interactive?: boolean }) {
  const [index, setIndex] = useState(0);
  const { top } = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, 480);
  const cam = useGlass();
  const base = ACTIONS + lift;
  const tag = [styles.tag, cam && { backgroundColor: 'transparent' }];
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
        <Photo url={person.photos[index]?.url ?? null} name={person.name} style={[styles.photo, { bottom: cam ? 0 : ACTIONS + 30 }]} />
        <TopShade height={top + 64} />
        {interactive && (
          <View style={[StyleSheet.absoluteFill, { bottom: base + 104, flexDirection: 'row' }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Önceki fotoğraf" style={{ flex: 1 }} onPress={() => move(-1)} />
            <Pressable accessibilityRole="button" accessibilityLabel="Sonraki fotoğraf" style={{ flex: 1 }} onPress={() => move(1)} />
          </View>
        )}
        <Curve width={width} height={base + 146} glass={cam} depth={62} shadow={46} tone={tone} />
        {count > 1 && (
          <View style={[styles.bars, { top: top + 8 }]} pointerEvents="none">
            {person.photos.map((p, i) => <View key={p.id} style={[styles.bar, i === index && { backgroundColor: '#fff' }]} />)}
          </View>
        )}
        <View style={[styles.tags, { top: top + 22 }]} pointerEvents="box-none">
          {room && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Şu an ${room} masasında, odalara git`} onPress={onRoom} style={tag}>
              {cam && <Glass radius={22} tint={glassOverPhoto} />}
              <Mic size={16} color="#fff" strokeWidth={2.6} /><Txt v="small" c="#fff">Şu an bir masada</Txt>
            </Pressable>
          )}
          {person.superLikedYou && <View style={tag} pointerEvents="none">{cam && <Glass radius={22} tint={glassOverPhoto} />}<Star size={15} color="#fff" fill="#fff" /><Txt v="small" c="#fff">Seni süper beğendi</Txt></View>}
        </View>
        <View style={[styles.voice, { bottom: base + 66 }]} pointerEvents="box-none"><VoiceIntro name={person.name} seconds={person.voiceSeconds} onOpen={onOpen} /></View>
        <Pressable onPress={onOpen} disabled={!interactive} accessibilityRole="button" accessibilityLabel={`${person.name}, ${person.age}. Profilin tamamını aç`} style={[styles.name, { bottom: base + 2 }]}>
          <Txt v="hero" c={tone.ink} numberOfLines={1} adjustsFontSizeToFit style={styles.big}>{person.name} <Txt v="hero" c={tone.ink} style={[styles.big, { fontFamily: font.body }]}>{person.age}</Txt></Txt>
          <View style={styles.place}>
            {person.verified && <BadgeCheck size={17} color={cam ? tone.ink : tone.muted} strokeWidth={2.4} accessibilityLabel="Selfie ile doğrulandı" />}
            <Txt v="small" c={cam ? tone.ink : tone.muted} numberOfLines={1}>{placeOf(person, person.distanceKm)}</Txt>
            <ChevronUp size={16} color={cam ? tone.ink : tone.muted} strokeWidth={2.6} />
          </View>
        </Pressable>
      </View>
    </ToneProvider>
  );
}

export type Motion = {
  /** Şu an çekilen kartın sahibi. */
  owner: SharedValue<string>;
  /** Kartın ne kadar çekildiği: -1 geç, 1 beğen. */
  drag: SharedValue<number>;
  /** Parmağın ekrandaki yüksekliği. */
  finger: SharedValue<number>;
  /** Akan rengin geride kalan kenarı, 0 ile 1 arası. */
  drain: SharedValue<number>;
};

/**
 * Destedeki kart. Çekerken neredeyse yerinde durur, hareketi üstüne akan renk (Flow) taşır.
 * Sıradaki kart üste gelince aynı bileşen kalır, fotoğraf yeniden yüklenmez.
 */
export function SwipeCard({ person, top, room, ref, motion, height, lift, onSwiped, onOpen, onRoom }: {
  person: Candidate; top: boolean; room?: string; ref: Ref<SwipeHandle>; motion: Motion; height: number; lift: number;
  onSwiped: (person: Candidate, kind: SwipeKind) => void; onOpen: () => void; onRoom: () => void;
}) {
  const width = Math.min(useWindowDimensions().width, 480);
  const { owner, drag, finger, drain } = motion;
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const armed = useSharedValue(false);
  const threshold = width * 0.28;

  const fling = (kind: SwipeKind) => {
    'worklet';
    owner.set(person.id);
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onSwiped, person, kind);
    };
    if (kind === 'super') {
      y.set(withTiming(-height * 1.1, { duration: 300 }, done));
      return;
    }
    const side = kind === 'like' ? 1 : -1;
    const flow = { duration: 340, easing: Easing.out(Easing.cubic) };
    x.set(withTiming(side * width, flow, done));
    drag.set(withTiming(side, flow));
  };
  useImperativeHandle(ref, () => ({ fling }));

  const pan = Gesture.Pan()
    .enabled(top)
    .activeOffsetX([-12, 12])
    .onStart((e) => {
      owner.set(person.id);
      drag.set(0);
      drain.set(0);
      finger.set(e.y);
    })
    .onUpdate((e) => {
      x.set(e.translationX);
      finger.set(e.y);
      drag.set(Math.max(-1, Math.min(1, e.translationX / width)));
      // Karar noktası parmakta hissedilir.
      const now = Math.abs(e.translationX) > threshold;
      if (now !== armed.get()) {
        armed.set(now);
        scheduleOnRN(now ? haptic.press : haptic.select);
      }
    })
    .onEnd((e) => {
      const flung = Math.abs(e.velocityX) > 900 && Math.sign(e.velocityX) === Math.sign(e.translationX);
      if (Math.abs(e.translationX) > threshold || flung) {
        fling(e.translationX > 0 ? 'like' : 'pass');
      } else {
        const back = { damping: 20, stiffness: 170, overshootClamping: true };
        x.set(withSpring(0, back));
        drag.set(withSpring(0, back));
        armed.set(false);
      }
    });

  const card = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * 0.14 }, { translateY: y.get() }] }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[StyleSheet.absoluteFill, card]} pointerEvents={top ? 'auto' : 'none'}>
        <CardFace lift={lift} person={person} room={room} interactive={top} onOpen={onOpen} onRoom={onRoom} />
      </Animated.View>
    </GestureDetector>
  );
}

const FlowPath = Animated.createAnimatedComponent(Path);

/** Kenardan parmağı izleyerek giren renk. Bırakınca ekranı kaplar, sonra öbür yandan akıp sıradaki kişiyi açar. */
export function Flow({ motion, height, tone }: { motion: Motion; height: number; tone: Tone }) {
  const width = Math.min(useWindowDimensions().width, 480);
  const edge = (at: number, bulge: number, y: number) => {
    'worklet';
    return `L${at} ${-60} C${at} ${y - 170} ${at + bulge} ${y - 130} ${at + bulge} ${y} C${at + bulge} ${y + 130} ${at} ${y + 170} ${at} ${height + 60}`;
  };
  const props = useAnimatedProps(() => {
    const p = Math.abs(motion.drag.get());
    const out = motion.drain.get();
    const y = motion.finger.get() || height / 2;
    if (p === 0 && out === 0) return { d: 'M0 0' };
    const swell = Math.sin(Math.min(1, p) * Math.PI) * 120 + Math.min(1, p * 8) * 24;
    const front = out > 0 ? width + 160 : p * (width + 160) - 24;
    const back = -40 + out * (width + 200);
    const tail = Math.sin(out * Math.PI) * 130;
    return { d: `M${back} -60 ${edge(front, swell, y)} L${back} ${height + 60} C${back} ${y + 170} ${back + tail} ${y + 130} ${back + tail} ${y} C${back + tail} ${y - 130} ${back} ${y - 170} ${back} -60 Z` };
  });
  const flip = useAnimatedStyle(() => ({ transform: [{ scaleX: motion.drag.get() < 0 ? -1 : 1 }] }));
  const { drag, finger, drain } = motion;
  const icon = (side: number, p: number, out: number, y: number) => {
    'worklet';
    const x = Math.min(width / 2, p * (width + 160) - 40);
    return {
      opacity: p > 0.04 ? Math.max(0, 1 - out * 2) : 0,
      transform: [{ translateX: side * (x - width / 2) + side * out * width * 0.5 }, { translateY: (y || height / 2) - height / 2 }, { scale: 0.45 + Math.min(1, p * 1.6) * 0.75 }],
    };
  };
  const heart = useAnimatedStyle(() => icon(1, drag.get(), drain.get(), finger.get()));
  const cross = useAnimatedStyle(() => icon(-1, -drag.get(), drain.get(), finger.get()));
  const pale = useAnimatedStyle(() => ({ opacity: motion.drag.get() > 0 ? 1 : 0 }));
  const dark = useAnimatedStyle(() => ({ opacity: motion.drag.get() < 0 ? 1 : 0 }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, flip]}>
        <Animated.View style={[StyleSheet.absoluteFill, pale]}><Svg width={width} height={height}><FlowPath animatedProps={props} fill={tone.flow} /></Svg></Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, dark]}><Svg width={width} height={height}><FlowPath animatedProps={props} fill={tone.ground} /></Svg></Animated.View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.middle, heart]}><Heart size={96} color={color.heart} fill={color.heart} /></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.middle, cross]}><X size={96} color={tone.ink} strokeWidth={2.6} /></Animated.View>
    </View>
  );
}

/** Kart yaklaştıkça ilgili düğme büyür, uzaklaşan küçülür. */
export function Pull({ motion, side, style, children }: { motion: Motion; side: 1 | -1; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: 1 + Math.max(-0.4, Math.min(0.4, motion.drag.get() * side)) * (side > 0 ? 0.14 : 0.4) }] }));
  return <Animated.View style={[style, grow]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  card: { flex: 1, overflow: 'hidden' },
  photo: { position: 'absolute', top: 0, left: 0, right: 0 },
  bars: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 5 },
  bar: { flex: 1, height: 3.5, borderRadius: 2, backgroundColor: 'rgba(12,14,18,0.4)' },
  tags: { position: 'absolute', left: 16, right: 120, alignItems: 'flex-start', gap: 8 },
  tag: { height: 44, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: glass, paddingHorizontal: 15, borderRadius: radius.pill },
  voice: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  name: { position: 'absolute', left: gutter, right: gutter, alignItems: 'center' },
  big: { fontSize: 35, lineHeight: 40, letterSpacing: -1.2 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  middle: { alignItems: 'center', justifyContent: 'center' },
});
