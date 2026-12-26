import { type BottomTabBarProps, Tabs } from 'expo-router/js-tabs';
import { Armchair, Heart, MessageCircle, User, type LucideIcon } from '@/ui/icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoomBar } from '@/features/RoomBar';
import { DeckTone, type Deck } from '@/features/deckTone';
import { useGlass } from '@/lib/appearance';
import { useInbox } from '@/lib/inbox';
import { useTappedNotice } from '@/lib/notices';
import { haptic } from '@/ui/haptics';
import { tinted } from '@/ui/Button';
import { Glass } from '@/ui/Glass';
import { alpha, color, gutter, type Tone } from '@/ui/theme';
import { Fade, ToneProvider, useToneFill } from '@/ui/tone';
import { DeckIcon } from '@/ui/DeckIcon';
import { RedHeart } from '@/ui/RedHeart';
import { Txt } from '@/ui/Txt';

type TabIcon = LucideIcon | typeof DeckIcon;
const TABS: Record<string, { label: string; icon: TabIcon }> = {
  index: { label: 'Keşfet', icon: DeckIcon },
  begenenler: { label: 'Beğenenler', icon: Heart },
  odalar: { label: 'Odalar', icon: Armchair },
  mesajlar: { label: 'Mesajlar', icon: MessageCircle },
  profil: { label: 'Profil', icon: User },
};

function Tab({ label, icon: Icon, on, badge, tone, onPress }: { label: string; icon: TabIcon; on: boolean; badge: number; tone: Tone; onPress: () => void }) {
  const cam = useGlass();
  const c = cam ? tone.ink : on ? tone.onChosen : tone.muted;
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={badge ? `${label}, ${badge} yeni` : label} onPress={onPress} style={[styles.tab, on && { flex: 2.5, backgroundColor: cam ? 'transparent' : tone.chosen }]}>
      {cam && on && <Glass radius={22} tint={tinted(tone)} />}
      <View>
        {on && Icon === Heart ? <RedHeart size={23} /> : <Icon size={22} color={c} fill={on ? c : 'none'} strokeWidth={2.2} />}
        {badge > 0 && !on && <View style={[styles.badge, { backgroundColor: tone.accent }]}><Txt v="tiny" c={tone.onAccent} style={{ fontSize: 11, lineHeight: 14 }}>{badge}</Txt></View>}
      </View>
      {on && <Txt v="small" c={c} numberOfLines={1}>{label}</Txt>}
    </Pressable>
  );
}

function Fill({ from, clear, style, children }: { from: 'ground' | 'raised'; clear: boolean; style?: ViewStyle; children: ReactNode }) {
  const fill = useToneFill((t) => t[from], clear);
  return <Animated.View style={[style, fill]}>{children}</Animated.View>;
}

function TabBar({ state, emitter, navigateToTab, deck }: BottomTabBarProps & { deck: Deck | null }) {
  const { bottom } = useSafeAreaInsets();
  const { unread, likes } = useInbox();
  const badges: Record<string, number> = { mesajlar: unread, begenenler: likes?.items.length ?? 0 };
  // Keşfet'te menü, kartın zeminiyle tek parça görünsün diye o kişinin tonunu alır.
  const here = state.routes[state.index]?.name === 'index' ? deck : null;
  const tone = here?.tone ?? color;
  const cam = useGlass();
  return (
    <ToneProvider tone={tone} blend={here?.blend}>
    <Fill from="ground" clear={cam} style={cam ? styles.floating : undefined}>
      {cam && !here && <Fade height={150} color={color.ground} />}
      <RoomBar />
      <View style={{ paddingHorizontal: gutter, paddingTop: 4, paddingBottom: Math.max(bottom - 8, 10) }}>
      <Fill from="raised" clear={cam} style={styles.pill}>
      {cam && <Glass frost radius={27} tint={alpha(tone.card, here ? 0.16 : 0.42)} />}
      <View style={{ flexDirection: 'row' }} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          return (
            <Tab key={route.key} {...tab} tone={tone} on={state.index === i} badge={badges[route.name] ?? 0}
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
  useTappedNotice();
  const [deck, setDeck] = useState<Deck | null>(null);
  return (
    <DeckTone.Provider value={setDeck}>
      <Tabs tabBar={(props) => <TabBar {...props} deck={deck} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.ground } }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="begenenler" />
        <Tabs.Screen name="odalar" />
        <Tabs.Screen name="mesajlar" />
        <Tabs.Screen name="profil" />
      </Tabs>
    </DeckTone.Provider>
  );
}

const styles = StyleSheet.create({
  floating: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  pill: { borderRadius: 27, padding: 5 },
  tab: { flex: 1, height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  badge: { position: 'absolute', top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
