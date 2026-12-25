import { type BottomTabBarProps, Tabs } from 'expo-router/js-tabs';
import { Armchair, Flame, MessageCircle, User, type LucideIcon } from '@/ui/icons';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoomBar } from '@/features/RoomBar';
import { useInbox } from '@/lib/inbox';
import { haptic } from '@/ui/haptics';
import { color, radius } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  index: { label: 'Keşfet', icon: Flame },
  odalar: { label: 'Odalar', icon: Armchair },
  mesajlar: { label: 'Mesajlar', icon: MessageCircle },
  profil: { label: 'Profil', icon: User },
};

function Tab({ label, icon: Icon, on, badge, onPress }: { label: string; icon: LucideIcon; on: boolean; badge: number; onPress: () => void }) {
  const pill = useAnimatedStyle(() => ({ opacity: withSpring(on ? 1 : 0), transform: [{ scaleX: withSpring(on ? 1 : 0.5, { damping: 14, stiffness: 220 }) }] }), [on]);
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={badge ? `${label}, ${badge} okunmamış` : label} onPress={onPress} style={styles.tab}>
      <View style={styles.iconBox}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: radius.pill, backgroundColor: color.cherrySoft }, pill]} />
        <View style={{ zIndex: 1 }}><Icon size={24} color={on ? color.cherry : color.muted} strokeWidth={on ? 2.6 : 2.2} /></View>
        {badge > 0 && <View style={styles.badge}><Txt v="tiny" c="#fff" style={{ fontSize: 11, lineHeight: 14 }}>{badge}</Txt></View>}
      </View>
      <Txt v="tiny" c={on ? color.cherry : color.muted}>{label}</Txt>
    </Pressable>
  );
}

function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const { unread } = useInbox();
  return (
    <View style={{ backgroundColor: color.card }}>
      <RoomBar />
      <View style={[styles.bar, { paddingBottom: Math.max(bottom, 10) }]} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          return (
            <Tab key={route.key} {...tab} on={state.index === i} badge={route.name === 'mesajlar' ? unread : 0}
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
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.ground } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="odalar" />
      <Tabs.Screen name="mesajlar" />
      <Tabs.Screen name="profil" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: 8, borderTopWidth: 1, borderColor: color.line },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 48 },
  iconBox: { width: 60, height: 32, alignItems: 'center', justifyContent: 'center' },
  badge: { zIndex: 2, position: 'absolute', top: -2, right: 10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: color.cherry, alignItems: 'center', justifyContent: 'center' },
});
