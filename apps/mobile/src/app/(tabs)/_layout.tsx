import { type BottomTabBarProps, Tabs } from 'expo-router/js-tabs';
import { Armchair, Flame, MessageCircle, User, type LucideIcon } from '@/ui/icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoomBar } from '@/features/RoomBar';
import { DeckTone } from '@/features/deckTone';
import { useInbox } from '@/lib/inbox';
import { haptic } from '@/ui/haptics';
import { color, type Tone } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  index: { label: 'Keşfet', icon: Flame },
  odalar: { label: 'Odalar', icon: Armchair },
  mesajlar: { label: 'Mesajlar', icon: MessageCircle },
  profil: { label: 'Profil', icon: User },
};

function Tab({ label, icon: Icon, on, badge, tone, onPress }: { label: string; icon: LucideIcon; on: boolean; badge: number; tone: Tone; onPress: () => void }) {
  const c = on ? tone.ink : tone.muted;
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={badge ? `${label}, ${badge} okunmamış` : label} onPress={onPress} style={styles.tab}>
      <View>
        <Icon size={24} color={c} fill={on ? c : 'none'} strokeWidth={2.2} />
        {badge > 0 && <View style={[styles.badge, { backgroundColor: tone.accent }]}><Txt v="tiny" c={tone.onAccent} style={{ fontSize: 11, lineHeight: 14 }}>{badge}</Txt></View>}
      </View>
      <Txt v="tiny" c={c} style={{ fontSize: 11.5 }}>{label}</Txt>
    </Pressable>
  );
}

function TabBar({ state, emitter, navigateToTab, deckTone }: BottomTabBarProps & { deckTone: Tone }) {
  const { bottom } = useSafeAreaInsets();
  const { unread } = useInbox();
  // Keşfet'te menü, kartın zeminiyle tek parça görünsün diye o kişinin tonunu alır.
  const tone = state.routes[state.index]?.name === 'index' ? deckTone : color;
  return (
    <View style={{ backgroundColor: tone.ground }}>
      <RoomBar />
      <View style={[styles.bar, { paddingBottom: Math.max(bottom, 10) }]} accessibilityRole="tablist">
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
    </View>
  );
}

export default function TabsLayout() {
  const [deckTone, setDeckTone] = useState<Tone>(color);
  return (
    <DeckTone.Provider value={setDeckTone}>
      <Tabs tabBar={(props) => <TabBar {...props} deckTone={deckTone} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.ground } }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="odalar" />
        <Tabs.Screen name="mesajlar" />
        <Tabs.Screen name="profil" />
      </Tabs>
    </DeckTone.Provider>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: 10 },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48 },
  badge: { position: 'absolute', top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
