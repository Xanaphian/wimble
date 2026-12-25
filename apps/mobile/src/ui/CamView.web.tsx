import { createElement, useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import type { Cam } from '@/lib/voice';
import { Photo } from './Photo';

const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } as const;

/** Önizlemede gerçek görüntü olmayan kişinin fotoğrafı hafifçe kıpırdar. */
function Pretend({ photo }: { photo: string }) {
  const drift = useSharedValue(0);
  useEffect(() => drift.set(withRepeat(withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }), -1, true)), [drift]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1.06 + drift.get() * 0.07 }, { translateX: drift.get() * 7 - 3 }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}><Photo url={photo} name="" style={StyleSheet.absoluteFill} /></Animated.View>;
}

export function CamView({ cam }: { cam: Cam }) {
  const video = useRef<HTMLVideoElement>(null);
  const track = cam.track?.publication.track;
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (track) {
      track.attach(el);
      return () => { track.detach(el); };
    }
    el.srcObject = cam.stream ?? null;
    return () => { el.srcObject = null; };
  }, [track, cam.stream]);
  if (cam.photo) return <Pretend photo={cam.photo} />;
  return createElement('video', { ref: video, autoPlay: true, playsInline: true, muted: true, style: { ...fill, transform: cam.mirror ? 'scaleX(-1)' : undefined } });
}
