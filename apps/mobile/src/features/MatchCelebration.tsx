import { cityOf, DISTRICTS, kmBetween, labelOf } from '@wimble/shared';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppearance } from '@/lib/appearance';
import { bothIn, placeIn } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useSession } from '@/lib/session';
import { Button, TextButton } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { MessageCircle } from '@/ui/icons';
import { useOverlay } from '@/ui/Overlay';
import { StatusBar } from '@/ui/StatusBar';
import { seaTone } from '@/ui/theme';
import { ToneProvider } from '@/ui/tone';
import { Txt } from '@/ui/Txt';
import { MeetMap } from './MeetMap';

/** Eşleşince ikinizin yeri haritada belirir ve birbirine bağlanır. Renkler haritanınkidir, fotoğraftan gelmez. */
export function MatchCelebration() {
  const { celebration, dismiss } = useInbox();
  const { me } = useSession();
  const { clearToast } = useOverlay();
  const { scheme } = useAppearance();
  const { top, bottom } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const id = celebration?.id;
  useEffect(() => {
    if (!id) return;
    haptic.success();
    clearToast();
  }, [id, clearToast]);
  if (!celebration || !me) return null;
  const { person, source, roomTitle } = celebration;
  const tone = seaTone();
  const place = labelOf(DISTRICTS, person.district);
  const km = kmBetween(me.district, person.district);
  const city = cityOf(person.district);
  // Uzaktaki ilçe şehriyle söylenir: "Ankara Çankaya’da".
  const full = city && city.id !== person.district && km > 60 ? `${city.label} ${place}` : place;
  const where = person.district === me.district ? `İkiniz de ${bothIn(place)}.` : `${person.name} ${placeIn(full)}, sana ${Math.max(1, km)} km uzakta.`;
  const from = source === 'room' && roomTitle;
  return (
    <ToneProvider tone={tone}>
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, { backgroundColor: tone.ground }]} accessibilityViewIsModal>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <MeetMap key={id} width={Math.min(window.width, 480)} height={window.height} foot={bottom + (from ? 288 : 236)} top={top} tone={tone}
          me={{ photo: me.photos[0]?.url ?? null, name: me.name, district: me.district }} other={person} />
        <View style={[styles.foot, { paddingBottom: bottom + 14 }]}>
          <View style={{ gap: 6 }}>
            <Txt v="hero" c={tone.ink} center>Eşleştiniz!</Txt>
            {from && <Txt c={tone.muted} center numberOfLines={2}>“{roomTitle}” masasında birbirinizi beğendiniz.</Txt>}
            <Txt c={tone.muted} center style={{ fontSize: 17, lineHeight: 24 }}>{where}</Txt>
          </View>
          <View style={{ gap: 4 }}>
            <Button title={`${person.name} ile yazış`} icon={MessageCircle} vivid onPress={() => { dismiss(); router.push(`/sohbet/${celebration.id}`); }} />
            <TextButton title="Sonra yazarım" tint={tone.ink} onPress={dismiss} />
          </View>
        </View>
      </Animated.View>
    </ToneProvider>
  );
}

const styles = StyleSheet.create({ foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, gap: 22 } });
