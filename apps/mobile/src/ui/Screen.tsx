import { ArrowLeft, X } from '@/ui/icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ambient } from './Ambient';
import { IconButton } from './Button';
import { color, gutter } from './theme';
import { Fade, TopFade } from './tone';
import { Txt } from './Txt';

/** Dönülecek ekran yoksa verilen sekme açılır. */
export function goBack(home: '/' | '/odalar' = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(home);
}

/** Sekme ekranlarının başlığı. */
export function TabHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top + 8, paddingHorizontal: gutter, paddingBottom: 10, minHeight: top + 70, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Txt v="title" style={{ flex: 1, fontSize: 38, lineHeight: 44, letterSpacing: -1.6 }}>{title}</Txt>
      {right}
    </View>
  );
}

/** Android ekranı kenardan kenara çizilir, klavye açılınca pencere küçülmez; orada da "padding" gerekir. Üstte geri düğmesi, altta sabit eylem alanı olan form ekranı. */
export function FormScreen({ title, note, children, footer, close, onBack, bare }: {
  title: string; note?: string; children: ReactNode; footer?: ReactNode; close?: boolean; onBack?: () => void; /** Gidilecek başka ekran yoksa geri düğmesi olmaz. */ bare?: boolean;
}) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.ground }} behavior="padding">
      <Ambient />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: gutter, paddingTop: top + (bare ? 34 : 62), paddingBottom: footer ? bottom + 104 : bottom + 32, gap: 18 }}>
        <View style={{ gap: 6, paddingBottom: 6 }}>
          <Txt v="title" style={{ fontSize: 36, lineHeight: 42, letterSpacing: -1.4 }}>{title}</Txt>
          {note && <Txt c={color.muted}>{note}</Txt>}
        </View>
        {children}
      </ScrollView>
      <TopFade height={top + (bare ? 24 : 92)} color={color.ground} />
      {!bare && (
        <View style={{ position: 'absolute', top: top + 6, left: 14 }}>
          <IconButton icon={close ? X : ArrowLeft} label={close ? 'Kapat' : 'Geri'} onPress={onBack ?? goBack} />
        </View>
      )}
      {footer && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: gutter, paddingBottom: bottom + 14 }} pointerEvents="box-none">
          <Fade height={bottom + 150} color={color.ground} />
          {/* Pasif düğme yarı saydamdır; arkasından geçen yazı okunmasın. */}
          <View style={{ backgroundColor: color.ground, borderRadius: 28 }}>{footer}</View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

export function Empty({ title, text, action, children }: { title: string; text: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 }}>
      {children}
      <Txt v="heading" center>{title}</Txt>
      <Txt c={color.muted} center style={{ maxWidth: 300 }}>{text}</Txt>
      {action && <View style={{ marginTop: 12, alignSelf: 'stretch', maxWidth: 320, width: '100%', marginHorizontal: 'auto' }}>{action}</View>}
    </View>
  );
}
