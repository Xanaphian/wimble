import type { Candidate, SwipeKind } from '@wimble/shared';
import { BadgeCheck, ChevronUp, Heart, Mic, Star, X } from '@/ui/icons';
import { useId, useImperativeHandle, useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useFrameCallback, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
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
import { RedHeart } from '@/ui/RedHeart';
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
          {person.why?.some((w) => w.kind === 'pick') && <View style={tag} pointerEvents="none">{cam && <Glass radius={22} tint={glassOverPhoto} />}<Heart size={15} color="#fff" fill="#fff" /><Txt v="small" c="#fff">Günün eşleşmesi</Txt></View>}
          {person.superLikedYou && <View style={tag} pointerEvents="none">{cam && <Glass radius={22} tint={glassOverPhoto} />}<Star size={15} color="#fff" fill="#fff" /><Txt v="small" c="#fff">Seni süper beğendi</Txt></View>}
        </View>
        <View style={[styles.voice, { bottom: base + 60 }]} pointerEvents="box-none"><VoiceIntro name={person.name} seconds={person.voiceSeconds} onOpen={onOpen} /></View>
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
export function SwipeCard({ person, top, room, ref, motion, height, lift, onSwiped, onCancel, onOpen, onRoom }: {
  person: Candidate; top: boolean; room?: string; ref: Ref<SwipeHandle>; motion: Motion; height: number; lift: number;
  onSwiped: (person: Candidate, kind: SwipeKind) => void; /** Kart uçarken parmakla tutuldu. */ onCancel: () => void; onOpen: () => void; onRoom: () => void;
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
      else scheduleOnRN(onCancel);
    };
    if (kind === 'super') {
      y.set(withTiming(-height * 1.1, { duration: 300 }, done));
      return;
    }
    const side = kind === 'like' ? 1 : -1;
    const flow = { duration: 400, easing: Easing.out(Easing.cubic) };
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

  const card = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * 0.1 }, { translateY: y.get() }, { rotate: `${(x.get() / width) * 3}deg` }, { scale: 1 + Math.min(1, Math.abs(x.get()) / width) * 0.09 }] }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[StyleSheet.absoluteFill, card]} pointerEvents={top ? 'auto' : 'none'}>
        <CardFace lift={lift} person={person} room={room} interactive={top} onOpen={onOpen} onRoom={onRoom} />
      </Animated.View>
    </GestureDetector>
  );
}

const FlowPath = Animated.createAnimatedComponent(Path);

/** Akan rengin katları: arkadaki ikisi saydamdır, önden gider ve geç çekilir. */
const LAYERS = [
  { opacity: 0.3, lead: 46, phase: 0, rise: 64 },
  { opacity: 0.55, lead: 22, phase: 2.1, rise: -46 },
  { opacity: 1, lead: 0, phase: 4, rise: 0 },
];
/** Önden sıçrayan damlalar: parmaktan yüksekliği, kenardan uzaklığı, boyu. */
const DROPS = [[-150, 46, 9], [-78, 92, 15], [34, 74, 7], [92, 104, 12], [176, 38, 10], [-226, 22, 6]] as const;
/** Beğenince kalpten saçılan küçük kalpler: yönü, uzaklığı, boyu. */
const SPARKS = Array.from({ length: 11 }, (_, i) => ({ angle: (i / 11) * 2 * Math.PI + (i % 3) * 0.2, reach: 130 + ((i * 53) % 90), size: 18 + ((i * 7) % 5) * 4, turn: ((i * 47) % 70) - 35 }));

/** Bırakınca oynayan patlama: renk ekranı kaplarken başlar, çekilirken biter. */
const burst = (p: number, out: number) => {
  'worklet';
  return out > 0 ? 0.5 + out * 0.5 : Math.max(0, (p - 0.6) / 0.4) * 0.5;
};

function Spark({ motion, angle, reach, size, turn }: { motion: Motion } & (typeof SPARKS)[number]) {
  const style = useAnimatedStyle(() => {
    const b = motion.drag.get() > 0 ? burst(motion.drag.get(), motion.drain.get()) : 0;
    const far = 1 - (1 - b) ** 3;
    return {
      opacity: b > 0.02 ? Math.min(1, (1 - b) * 2.4) : 0,
      transform: [{ translateX: Math.cos(angle) * reach * far }, { translateY: Math.sin(angle) * reach * far + b * b * 70 }, { rotate: `${turn * far}deg` }, { scale: 0.3 + Math.sin(Math.min(1, b * 1.3) * Math.PI) }],
    };
  });
  return <Animated.View style={[styles.spark, style]}><RedHeart size={size} /></Animated.View>;
}

function Ripple({ motion, side, late, tint }: { motion: Motion; side: 1 | -1; late: number; tint: string }) {
  const style = useAnimatedStyle(() => {
    const p = motion.drag.get() * side;
    const b = p > 0 ? Math.max(0, burst(p, motion.drain.get()) - late) / (1 - late) : 0;
    return { opacity: b > 0 ? (1 - b) * 0.7 : 0, transform: [{ scale: 0.5 + b * 3 }] };
  });
  return <Animated.View style={[styles.ripple, { borderColor: tint }, style]} />;
}

/**
 * Kenardan parmağı izleyerek giren renk. Üç katlı bir sıvı gibi dalgalanır, önünden damlalar sıçrar.
 * Bırakınca ekranı kaplar, sonra öbür yandan akıp sıradaki kişiyi açar.
 */
export function Flow({ motion, height, tone }: { motion: Motion; height: number; tone: Tone }) {
  const width = Math.min(useWindowDimensions().width, 480);
  const id = useId().replace(/\W/g, '');
  const { drag, finger, drain } = motion;
  const time = useSharedValue(0);
  useFrameCallback((frame) => { if (drag.get() !== 0) time.set(frame.timeSinceFirstFrame / 1000); });

  // Reanimated yalnızca doğrudan okunan değerleri izler; o yüzden değerler alt işlevlere parametreyle geçer.
  type Now = { drag: number; out: number; finger: number; t: number };

  /** Bir katın ön ve arka kenarı. */
  const shape = (layer: (typeof LAYERS)[number], now: Now) => {
    'worklet';
    const p = Math.min(1, Math.abs(now.drag));
    const { out, t } = now;
    const arch = Math.sin(p * Math.PI);
    const wave = Math.sin(t * 3.4 + layer.phase);
    const y = (now.finger || height / 2) + (layer.rise + wave * 16) * Math.min(1, p * 4);
    const swell = arch * (122 + wave * 12) + Math.min(1, p * 8) * 24;
    const front = out > 0 ? width + 220 : p * (width + 160) - 24 + layer.lead * Math.min(1, p * 5);
    const back = -70 + out * (width + 260) - layer.lead * 1.6 * Math.sin(out * Math.PI);
    const tail = Math.sin(out * Math.PI) * (130 + wave * 14);
    return { p, out, y, swell, front, back, tail, arch, wave };
  };
  const edge = (at: number, bulge: number, y: number, wave: number) => {
    'worklet';
    const up = 170 + wave * 14;
    const down = 170 - wave * 14;
    return `C${at} ${y - up} ${at + bulge} ${y - 130} ${at + bulge} ${y} C${at + bulge} ${y + 130} ${at} ${y + down} ${at} ${height + 60}`;
  };
  const body = (layer: (typeof LAYERS)[number], drops: boolean, now: Now) => {
    'worklet';
    if (now.drag === 0) return 'M0 0';
    const { out, y, swell, front, back, tail, arch, wave, p } = shape(layer, now);
    let d = `M${back} -60 L${front} -60 ${edge(front, swell, y, wave)} L${back} ${height + 60} C${back} ${y + 170} ${back + tail} ${y + 130} ${back + tail} ${y} C${back + tail} ${y - 130} ${back} ${y - 170} ${back} -60 Z`;
    if (drops && out === 0 && p > 0.05) {
      for (const [dy, dx, size] of DROPS) {
        // Damla, bulunduğu yükseklikteki kenarın önünde durur.
        const near = Math.max(0, 1 - Math.abs(dy) / 190);
        const r = size * Math.min(1, arch * 1.5);
        const cx = front + swell * near * near * (3 - 2 * near) + dx * arch * (0.8 + wave * 0.12);
        const cy = y + dy + Math.sin(now.t * 2.6 + dx) * 9;
        d += ` M${cx - r} ${cy} a${r} ${r} 0 1 1 ${r * 2} 0 a${r} ${r} 0 1 1 ${-r * 2} 0 Z`;
      }
    }
    return d;
  };
  const far = useAnimatedProps(() => ({ d: body(LAYERS[0]!, false, { drag: drag.get(), out: drain.get(), finger: finger.get(), t: time.get() }) }));
  const middle = useAnimatedProps(() => ({ d: body(LAYERS[1]!, false, { drag: drag.get(), out: drain.get(), finger: finger.get(), t: time.get() }) }));
  const main = useAnimatedProps(() => ({ d: body(LAYERS[2]!, true, { drag: drag.get(), out: drain.get(), finger: finger.get(), t: time.get() }) }));
  // Sıvının kenarında ince bir ışık.
  const rim = useAnimatedProps(() => {
    if (drag.get() === 0) return { d: 'M0 0' };
    const { front, swell, y, wave } = shape(LAYERS[2]!, { drag: drag.get(), out: drain.get(), finger: finger.get(), t: time.get() });
    return { d: `M${front} -60 ${edge(front, swell, y, wave)}` };
  });

  const flip = useAnimatedStyle(() => ({ transform: [{ scaleX: drag.get() < 0 ? -1 : 1 }] }));
  const icon = (side: 1 | -1, now: Now) => {
    'worklet';
    const p = Math.max(0, now.drag * side);
    const { out, t } = now;
    const x = Math.min(width / 2, p * (width + 160) - 40);
    // Karar noktasını geçince kalp atar, çarpı titrer.
    const ready = p > 0.28 && out === 0;
    const beat = ready && side > 0 ? Math.max(0, Math.sin(t * 9)) ** 3 * 0.16 : 0;
    const shake = ready && side < 0 ? Math.sin(t * 26) * 5 * (1 - p) : 0;
    return {
      opacity: p > 0.04 ? Math.max(0, 1 - Math.max(0, out - 0.12) * 2.2) : 0,
      transform: [
        { translateX: side * (x - width / 2) }, { translateY: ((now.finger || height / 2) - height / 2) * (1 - Math.max(0, p - 0.5)) },
        { rotate: `${side > 0 ? (1 - Math.min(1, p * 2)) * -18 : shake - out * 90}deg` },
        { scale: 0.4 + Math.min(1, p * 1.7) * 0.75 + beat + (side > 0 ? out * 0.9 : -out * 0.7) },
      ],
    };
  };
  const heart = useAnimatedStyle(() => icon(1, { drag: drag.get(), out: drain.get(), finger: finger.get(), t: time.get() }));
  const cross = useAnimatedStyle(() => icon(-1, { drag: drag.get(), out: drain.get(), finger: finger.get(), t: time.get() }));
  // Çarpının iki çizgisi çektikçe sırayla çizilir.
  const first = useAnimatedProps(() => ({ strokeDashoffset: 80 * (1 - Math.max(0, Math.min(1, -drag.get() * 7))) }));
  const second = useAnimatedProps(() => ({ strokeDashoffset: 80 * (1 - Math.max(0, Math.min(1, -drag.get() * 7 - 0.9))) }));
  const like = useAnimatedStyle(() => ({ opacity: drag.get() > 0 ? 1 : 0 }));
  const pass = useAnimatedStyle(() => ({ opacity: drag.get() < 0 ? 1 : 0 }));
  // Geçerken fotoğraf kararır.
  const dim = useAnimatedStyle(() => ({ opacity: drain.get() > 0 ? 0 : Math.min(0.5, Math.max(0, -drag.get()) * 1.3) }));

  const liquid = (name: string, from: string, to: string, light: number) => (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={`${name}${id}`} x1="0" y1="0" x2={width} y2={height * 0.5} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <FlowPath animatedProps={far} fill={from} fillOpacity={LAYERS[0]!.opacity} />
      <FlowPath animatedProps={middle} fill={from} fillOpacity={LAYERS[1]!.opacity} />
      <FlowPath animatedProps={main} fill={`url(#${name}${id})`} />
      <FlowPath animatedProps={rim} fill="none" stroke="#fff" strokeOpacity={light} strokeWidth={2} />
    </Svg>
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, dim]} />
      <Animated.View style={[StyleSheet.absoluteFill, flip]}>
        <Animated.View style={[StyleSheet.absoluteFill, like]}>{liquid('b', tone.flow, tone.flowDeep, 0.75)}</Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, pass]}>{liquid('g', tone.raised, tone.ground, 0.3)}</Animated.View>
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, styles.middle]}>
        <Ripple motion={motion} side={1} late={0} tint="#fff" />
        <Ripple motion={motion} side={1} late={0.18} tint="#FF5A6E" />
        <Ripple motion={motion} side={-1} late={0} tint={tone.muted} />
        {SPARKS.map((s) => <Spark key={s.angle} motion={motion} {...s} />)}
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.middle, heart]}><RedHeart size={124} /></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.middle, cross]}>
        <Svg width={112} height={112} viewBox="0 0 80 80">
          <FlowPath animatedProps={first} d="M16 16L64 64" stroke={tone.ink} strokeWidth={11} strokeLinecap="round" strokeDasharray={[80, 80]} />
          <FlowPath animatedProps={second} d="M64 16L16 64" stroke={tone.ink} strokeWidth={11} strokeLinecap="round" strokeDasharray={[80, 80]} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Kart yaklaştıkça ilgili düğme büyür, uzaklaşan küçülür. */
export function Pull({ motion, side, style, children }: { motion: Motion; side: 1 | -1; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: 1 + Math.max(-0.4, Math.min(0.4, motion.drag.get() * side)) * (side > 0 ? 0.14 : 0.4) }] }));
  return <Animated.View style={[style, grow]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  spark: { position: 'absolute' },
  ripple: { position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 3 },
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
