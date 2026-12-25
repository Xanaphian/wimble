import { Gabarito_600SemiBold } from '@expo-google-fonts/gabarito/600SemiBold';
import { Gabarito_700Bold } from '@expo-google-fonts/gabarito/700Bold';
import { Gabarito_800ExtraBold } from '@expo-google-fonts/gabarito/800ExtraBold';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MatchCelebration } from '@/features/MatchCelebration';
import { InboxProvider } from '@/lib/inbox';
import { RoomProvider } from '@/lib/room';
import { SessionProvider, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { OverlayProvider } from '@/ui/Overlay';
import { Empty } from '@/ui/Screen';
import { color } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync();

function Screens() {
  const { status, retry } = useSession();
  useEffect(() => { if (status !== 'loading') SplashScreen.hide(); }, [status]);
  if (status === 'loading') return <View style={{ flex: 1, backgroundColor: color.cherry }} />;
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
      <Stack.Protected guard={status === 'in'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="oda/[id]" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: color.night } }} />
        <Stack.Screen name="oda/yeni" options={{ presentation: 'modal' }} />
        <Stack.Screen name="sohbet/[id]" />
        <Stack.Screen name="kisi/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="suzgec" options={{ presentation: 'modal' }} />
        <Stack.Screen name="duzenle" />
      </Stack.Protected>
      <Stack.Screen name="kosullar" />
      <Stack.Screen name="gizlilik" />
    </Stack>
  );
}

export default function Layout() {
  const [ready] = useFonts({
    Gabarito_600SemiBold, Gabarito_700Bold, Gabarito_800ExtraBold,
    InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold,
  });
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.cherrySoft }}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        {/* Geniş ekranda (web, tablet) telefon genişliğinde ortalanır. */}
        <View style={{ flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', overflow: 'hidden', backgroundColor: color.ground }}>
          <OverlayProvider>
            <SessionProvider>
              <InboxProvider>
                <RoomProvider>
                  <Screens />
                  <MatchCelebration />
                </RoomProvider>
              </InboxProvider>
            </SessionProvider>
          </OverlayProvider>
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
