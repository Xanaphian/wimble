import { Pressable, StyleSheet, View } from 'react-native';
import { haptic } from './haptics';
import { color } from './theme';
import { Txt } from './Txt';

export function Toggle({ label, note, on, onChange }: { label: string; note: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => { haptic.select(); onChange(!on); }} style={styles.toggle}>
      <View style={{ flex: 1 }}><Txt v="strong">{label}</Txt><Txt v="small" c={color.muted}>{note}</Txt></View>
      <View style={[styles.track, { backgroundColor: on ? color.accent : color.line }]}><View style={[styles.knob, { backgroundColor: on ? color.onAccent : color.card, marginLeft: on ? 22 : 0 }]} /></View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 14 },
  track: { width: 52, height: 30, borderRadius: 15, padding: 3 },
  knob: { width: 24, height: 24, borderRadius: 12 },
});
