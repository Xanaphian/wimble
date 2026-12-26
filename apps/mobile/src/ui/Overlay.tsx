import type { LucideIcon } from '@/ui/icons';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideInUp, SlideOutDown, SlideOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText } from '@/lib/api';
import { useGlass } from '@/lib/appearance';
import { AboveAll } from './AboveAll';
import { Glass } from './Glass';
import { haptic } from './haptics';
import { color, radius, themed } from './theme';
import { Txt } from './Txt';

export type SheetAction = { label: string; icon?: LucideIcon; danger?: boolean; onPress: () => unknown };
type SheetContent = { title?: string; text?: string; header?: ReactNode; actions: SheetAction[] };
type ToastContent = { text: string; action?: { label: string; onPress: () => void } };

const Context = createContext<{ sheet: (s: SheetContent) => void; toast: (t: ToastContent | string) => void; clearToast: () => void } | null>(null);

export function useOverlay() {
  const overlay = useContext(Context);
  if (!overlay) throw new Error('OverlayProvider eksik');
  return overlay;
}

/** Bir isteği çalıştırır, başarısızsa sunucunun Türkçe iletisini gösterir. */
export function useAttempt() {
  const { toast } = useOverlay();
  return useCallback(async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await work();
    } catch (error) {
      toast(errorText(error));
      return undefined;
    }
  }, [toast]);
}

export function OverlayProvider({ children }: { children: ReactNode }) {
  const cam = useGlass();
  const [sheet, setSheet] = useState<SheetContent | null>(null);
  const [toast, setToast] = useState<(ToastContent & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  // Android'in geri tuşu ve klavyedeki Esc arkadaki ekrandan önce açık listeyi kapatır.
  const open = !!sheet;
  useEffect(() => {
    if (!open) return;
    Keyboard.dismiss();
    if (Platform.OS === 'web') {
      const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setSheet(null); };
      window.addEventListener('keydown', close);
      return () => window.removeEventListener('keydown', close);
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setSheet(null); return true; });
    return () => back.remove();
  }, [open]);

  const value = useMemo(() => ({
    sheet: setSheet,
    clearToast: () => setToast(null),
    toast: (t: ToastContent | string) => {
      clearTimeout(timer.current);
      setToast({ ...(typeof t === 'string' ? { text: t } : t), key: Date.now() });
      timer.current = setTimeout(() => setToast(null), typeof t === 'string' ? 3500 : 8000);
    },
  }), []);

  return (
    <Context.Provider value={value}>
      {children}
      <AboveAll active={open || !!toast}>
      {sheet && (
        <View style={StyleSheet.absoluteFill}>
          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={StyleSheet.absoluteFill}>
            <Pressable accessibilityLabel="Kapat" style={styles.scrim} onPress={() => setSheet(null)} />
          </Animated.View>
          <Animated.View entering={SlideInDown.duration(260)} exiting={SlideOutDown.duration(180)} style={styles.sheet} accessibilityViewIsModal>
            {/* Küçük ekranda uzun liste taşmaz, kayar. */}
            <ScrollView style={{ maxHeight: height - top - 60 }} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: bottom + 12 }} bounces={false} keyboardShouldPersistTaps="handled">
            {sheet.header}
            {(sheet.title || sheet.text) && (
              <View style={{ paddingHorizontal: 8, paddingBottom: 10, gap: 5 }}>
                {sheet.title && <Txt v="heading">{sheet.title}</Txt>}
                {sheet.text && <Txt c={color.muted}>{sheet.text}</Txt>}
              </View>
            )}
            {[...sheet.actions, { label: 'Vazgeç', onPress: () => {} } as SheetAction].map((a, i) => (
              <Pressable
                key={a.label} accessibilityRole="button"
                onPress={() => {
                  haptic.tap();
                  setSheet(null);
                  a.onPress();
                }}
                style={({ pressed }) => [styles.action, i === sheet.actions.length && styles.cancel, cam && styles.actionGlass, !cam && pressed && { backgroundColor: color.raised }]}
              >
                {cam && <Glass radius={27} />}
                {a.icon && <a.icon size={21} strokeWidth={2.3} color={a.danger ? color.danger : color.ink} />}
                <Txt v={a.label.length > 48 ? 'body' : 'label'} style={{ flexShrink: 1 }} c={a.danger ? color.danger : i === sheet.actions.length ? color.muted : color.ink}>{a.label}</Txt>
              </Pressable>
            ))}
            </ScrollView>
          </Animated.View>
        </View>
      )}
      {toast && (
        <Animated.View key={toast.key} entering={SlideInUp.duration(220)} exiting={SlideOutUp.duration(180)} style={[styles.toast, { top: top + 10 }]} accessibilityLiveRegion="polite" role="alert">
          <Txt v="small" style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>{toast.text}</Txt>
          {toast.action && (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { setToast(null); toast.action!.onPress(); }}>
              <Txt v="label" c={color.accent} style={{ fontSize: 15 }}>{toast.action.label}</Txt>
            </Pressable>
          )}
        </Animated.View>
      )}
      </AboveAll>
    </Context.Provider>
  );
}

const styles = themed(() => StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(6,8,12,0.62)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.card, borderTopLeftRadius: radius.l, borderTopRightRadius: radius.l, paddingTop: 20 },
  action: { minHeight: 54, borderRadius: radius.s, paddingHorizontal: 8, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionGlass: { borderRadius: 27, paddingHorizontal: 18, marginTop: 9 },
  cancel: { justifyContent: 'center', marginTop: 4 },
  toast: { position: 'absolute', left: 14, right: 14, minHeight: 52, borderRadius: radius.m, paddingHorizontal: 18, paddingVertical: 14, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.raised, flexDirection: 'row', alignItems: 'center', gap: 14 },
}));
