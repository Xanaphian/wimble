import { ArrowLeft, X } from '@/ui/icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ambient } from './Ambient';
import { IconButton } from './Button';
import { color, gutter } from './theme';
import { Txt } from './Txt';

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** Sekme ekranlarının başlığı. */
export function TabHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top + 8, paddingHorizontal: gutter, paddingBottom: 10, minHeight: top + 70, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Txt v="title" style={{ flex: 1 }}>{title}</Txt>
      {right}
    </View>
  );
}

/** Üstte geri düğmesi, altta sabit eylem alanı olan form ekranı. */
export function FormScreen({ title, note, children, footer, close, onBack }: {
  title: string; note?: string; children: ReactNode; footer?: ReactNode; close?: boolean; onBack?: () => void;
}) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Ambient />
      <View style={{ paddingTop: top + 6, paddingHorizontal: 10 }}>
        <IconButton icon={close ? X : ArrowLeft} label={close ? 'Kapat' : 'Geri'} onPress={onBack ?? goBack} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: gutter, paddingTop: 6, paddingBottom: 32, gap: 28 }}>
        <View style={{ gap: 6 }}>
          <Txt v="title">{title}</Txt>
          {note && <Txt c={color.muted}>{note}</Txt>}
        </View>
        {children}
      </ScrollView>
      {footer && <View style={{ paddingHorizontal: gutter, paddingTop: 10, paddingBottom: bottom + 14 }}>{footer}</View>}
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
