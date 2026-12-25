import { type BottomTabBarProps, Tabs } from 'expo-router/js-tabs';
import { Armchair, Flame, MessageCircle, User, type LucideIcon } from '@/ui/icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoomBar } from '@/features/RoomBar';
import { DeckTone, type Deck } from '@/features/deckTone';
import { useInbox } from '@/lib/inbox';
import { haptic } from '@/ui/haptics';
import { color, gutter, type Tone } from '@/ui/theme';
import { ToneProvider, useToneFill } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  index: { label: 'Keşfet', icon: Flame },
  odalar: { label: 'Odalar', icon: Armchair },
  mesajlar: { label: 'Mesajlar', icon: MessageCircle },
  profil: { label: 'Profil', icon: User },
};

function Tab({ label, icon: Icon, on, badge, tone, onPress }: { label: string; icon: LucideIcon; on: boolean; badge: number; tone: Tone; onPress: () => void }) {
  const c = on ? tone.onChosen : tone.muted;
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={badge ? `${label}, ${badge} okunmamış` : label} onPress={onPress} style={[styles.tab, on && { flex: 1.7, backgroundColor: tone.chosen }]}>
      <View>
        <Icon size={22} color={c} fill={on ? c : 'none'} strokeWidth={2.2} />
        {badge > 0 && <View style={[styles.badge, { backgroundColor: tone.accent }]}><Txt v="tiny" c={tone.onAccent} style={{ fontSize: 11, lineHeight: 14 }}>{badge}</Txt></View>}
      </View>
      {on && <Txt v="small" c={c}>{label}</Txt>}
    </Pressable>
  );
}

function Fill({ from, style, children }: { from: 'ground' | 'raised'; style?: ViewStyle; children: ReactNode }) {
  return <Animated.View style={[style, useToneFill((t) => t[from])]}>{children}</Animated.View>;
}

function TabBar({ state, emitter, navigateToTab, deck }: BottomTabBarProps & { deck: Deck | null }) {
  const { bottom } = useSafeAreaInsets();
  const { unread } = useInbox();
  // Keşfet'te menü, kartın zeminiyle tek parça görünsün diye o kişinin tonunu alır.
  const here = state.routes[state.index]?.name === 'index' ? deck : null;
  const tone = here?.tone ?? color;
  return (
    <ToneProvider tone={tone} blend={here?.blend}>
    <Fill from="ground">
      <RoomBar />
      <View style={{ paddingHorizontal: gutter, paddingTop: 4, paddingBottom: Math.max(bottom - 8, 10) }}>
      <Fill from="raised" style={styles.pill}>
      <View style={{ flexDirection: 'row' }} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          return (
            <Tab key={route.key} {...tab} tone={tone} on={state.index === i} badge={route.name === 'mesajlar' ? unread : 0}
              onPress={() => {
                haptic.select();
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (state.index !== i && !event.defaultPrevented) navigateToTab(route.key);
              }} />
          );
        })}
      </View>
      </Fill>
      </View>
    </Fill>
    </ToneProvider>
  );
}

export default function TabsLayout() {
  const [deck, setDeck] = useState<Deck | null>(null);
  return (
    <DeckTone.Provider value={setDeck}>
      <Tabs tabBar={(props) => <TabBar {...props} deck={deck} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.ground } }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="odalar" />
        <Tabs.Screen name="mesajlar" />
        <Tabs.Screen name="profil" />
      </Tabs>
    </DeckTone.Provider>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: 27, padding: 5 },
  tab: { flex: 1, height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  badge: { position: 'absolute', top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
