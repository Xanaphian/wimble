import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Figtree_800ExtraBold } from '@expo-google-fonts/figtree/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MatchCelebration } from '@/features/MatchCelebration';
import { AppearanceProvider, Repaint, useAppearance } from '@/lib/appearance';
import { InboxProvider, useInbox } from '@/lib/inbox';
import { RoomProvider } from '@/lib/room';
import { useNotices } from '@/lib/notices';
import { SessionProvider, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { AboveAll } from '@/ui/AboveAll';
import { OverlayProvider } from '@/ui/Overlay';
import { Empty } from '@/ui/Screen';
import { color } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync();

function Screens() {
  const { status, retry } = useSession();
  useNotices();
  useEffect(() => { if (status !== 'loading') SplashScreen.hide(); }, [status]);
  if (status === 'loading') return <View style={{ flex: 1, backgroundColor: color.ground }} />;
  if (status === 'offline') {
    return <Empty title="Bağlantı kurulamadı" text="İnternetini kontrol et. Oturumun açık, kaldığın yerden devam edeceksin." action={<Button title="Yeniden dene" onPress={retry} />} />;
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.ground } }}>
      <Stack.Protected guard={status === 'out'}>
        <Stack.Screen name="giris" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'new'}>
        <Stack.Screen name="tanisma" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'closed'}>
        <Stack.Screen name="kapali" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'in'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="oda/[id]" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: color.ground } }} />
        <Stack.Screen name="oda/yeni" options={{ presentation: 'modal' }} />
        <Stack.Screen name="bildirimler" />
        <Stack.Screen name="sohbet/[id]" />
        <Stack.Screen name="kisi/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="suzgec" options={{ presentation: 'modal' }} />
        <Stack.Screen name="duzenle" />
        <Stack.Screen name="ses" />
        <Stack.Screen name="plus" options={{ presentation: 'modal' }} />
        <Stack.Screen name="bulusma/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="biten" />
        <Stack.Screen name="selfie" />
      </Stack.Protected>
      <Stack.Screen name="kosullar" />
      <Stack.Screen name="gizlilik" />
      <Stack.Screen name="siralama" />
      <Stack.Screen name="fotografim" />
    </Stack>
  );
}

/** Oda ekranı açıkken gelen eşleşme de görünsün. */
const Celebration = () => <AboveAll active={!!useInbox().celebration}><MatchCelebration /></AboveAll>;

/** Geniş ekranda (web, tablet) telefon genişliğinde ortalanır. */
function Frame({ children }: { children: ReactNode }) {
  const { scheme } = useAppearance();
  return (
    <View style={{ flex: 1, backgroundColor: scheme === 'dark' ? '#07090d' : color.raised }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', overflow: 'hidden', backgroundColor: color.ground }}>{children}</View>
    </View>
  );
}

export default function Layout() {
  const [ready] = useFonts({ Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold });
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppearanceProvider>
          <Frame>
            <OverlayProvider>
              <SessionProvider>
                <InboxProvider>
                  <RoomProvider>
                    <Repaint><Screens /></Repaint>
                    <Celebration />
                  </RoomProvider>
                </InboxProvider>
              </SessionProvider>
            </OverlayProvider>
          </Frame>
        </AppearanceProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
