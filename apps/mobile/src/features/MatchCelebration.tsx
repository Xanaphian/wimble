import { router } from 'expo-router';
import { MessageCircle } from '@/ui/icons';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppearance } from '@/lib/appearance';
import { useInbox } from '@/lib/inbox';
import { useSession } from '@/lib/session';
import { Ambient } from '@/ui/Ambient';
import { Button, TextButton } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { useOverlay } from '@/ui/Overlay';
import { Photo } from '@/ui/Photo';
import { StatusBar } from '@/ui/StatusBar';
import { toneOf } from '@/ui/theme';
import { ToneProvider } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

/** İki fotoğraf iki yandan gelip aynı masada buluşur. */
export function MatchCelebration() {
  const { celebration, dismiss } = useInbox();
  const { me } = useSession();
  const { clearToast } = useOverlay();
  const { scheme } = useAppearance();
  const { bottom } = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, 480);
  const meet = useSharedValue(0);
  const id = celebration?.id;
  useEffect(() => {
    if (!id) return;
    haptic.success();
    clearToast();
    meet.set(0);
    meet.set(withDelay(120, withSpring(1, { damping: 16, stiffness: 130 })));
  }, [id, meet, clearToast]);
  const size = width * 0.5;
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - meet.get()) * -width }, { rotate: '-7deg' }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - meet.get()) * width }, { rotate: '6deg' }] }));
  if (!celebration || !me) return null;
  const { person, source, roomTitle } = celebration;
  const tone = toneOf(person.photo);
  return (
    <ToneProvider tone={tone}>
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, styles.back, { backgroundColor: tone.ground, paddingBottom: bottom + 20 }]} accessibilityViewIsModal>
      <Ambient />
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.photos}>
        <Animated.View style={left}><Photo url={me.photos[0]?.url ?? null} name={me.name} style={[styles.photo, { width: size, height: size * 1.25 }]} /></Animated.View>
        <Animated.View style={[{ marginLeft: -size * 0.24, marginTop: size * 0.3 }, right]}><Photo url={person.photo} name={person.name} style={[styles.photo, { width: size, height: size * 1.25 }]} /></Animated.View>
      </View>
      <View style={{ gap: 8 }}>
        <Txt v="hero" c={tone.ink} center>Eşleştiniz!</Txt>
        <Txt c={tone.muted} center style={{ fontSize: 18, lineHeight: 25 }}>
          {source === 'room' && roomTitle ? `Sen ve ${person.name}, “${roomTitle}” masasında birbirinizi beğendiniz.` : `Sen ve ${person.name} birbirinizi beğendiniz.`}
        </Txt>
      </View>
      <View style={{ gap: 6 }}>
        <Button title={`${person.name} ile yazış`} icon={MessageCircle} onPress={() => { dismiss(); router.push(`/sohbet/${celebration.id}`); }} />
        <TextButton title="Sonra yazarım" tint={tone.ink} onPress={dismiss} />
      </View>
    </Animated.View>
    </ToneProvider>
  );
}

const styles = StyleSheet.create({
  back: { paddingHorizontal: 24, justifyContent: 'flex-end', gap: 34 },
  photos: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start' },
  photo: { borderRadius: 34 },
});
