import { Minus, Plus } from '@/ui/icons';
import type { ReactNode } from 'react';
import { useState, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, type TextInputInstance, View, type TextInputProps } from 'react-native';
import { useGlass } from '@/lib/appearance';
import { IconButton, tinted } from './Button';
import { Glass } from './Glass';
import { haptic } from './haptics';
import { Panel } from './Panel';
import { color, radius, type, themed } from './theme';
import { Txt } from './Txt';

export function Field({ label, hint, counter, style, ref, ...rest }: TextInputProps & { label: string; hint?: string; counter?: boolean; ref?: Ref<TextInputInstance> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <Txt v="small" c={color.muted}>{label}</Txt>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={color.muted}
        selectionColor={color.accent}
        {...rest}
        onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
        style={[styles.input, rest.multiline && styles.multiline, focused && styles.focused, style]}
      />
      {(hint || counter) && (
        <View style={styles.under}>
          <Txt v="small" c={color.muted} style={{ flex: 1 }}>{hint ?? ''}</Txt>
          {counter && <Txt v="small" c={color.muted}>{(rest.value ?? '').length}/{rest.maxLength}</Txt>}
        </View>
      )}
    </View>
  );
}

export function Chip({ label, on, onPress, disabled }: { label: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  const cam = useGlass();
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: on, disabled }} disabled={disabled}
      onPress={() => { haptic.select(); onPress(); }}
      style={({ pressed }) => [styles.chip, on && styles.chipOn, cam && styles.chipGlass, { opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      {cam && <Glass radius={22} tint={on ? tinted(color) : undefined} />}
      <Txt v="strong" c={on && !cam ? color.onAccent : color.ink} style={{ fontSize: 15, lineHeight: 20 }}>{label}</Txt>
    </Pressable>
  );
}

export function Chips<T extends string>({ options, value, onChange, max }: {
  options: readonly { id: T; label: string }[]; value: readonly T[]; onChange: (next: T[]) => void; max?: number;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <Chip key={o.id} label={o.label} on={on} disabled={!on && max !== undefined && max > 1 && value.length >= max}
            onPress={() => onChange(max === 1 ? [o.id] : on ? value.filter((v) => v !== o.id) : [...value, o.id])} />
        );
      })}
    </View>
  );
}

export function Stepper({ label, value, min, max, step = 1, format = String, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; format?: (n: number) => string; onChange: (n: number) => void;
}) {
  const set = (n: number) => onChange(Math.max(min, Math.min(max, n)));
  return (
    <View style={styles.stepper} accessibilityLabel={`${label}: ${format(value)}`}>
      <Txt v="strong" style={{ flex: 1 }}>{label}</Txt>
      <IconButton icon={Minus} label={`${label} azalt`} onPress={() => set(value - step)} ground={color.raised} tint={color.accent} />
      <Txt v="label" center style={{ minWidth: 66 }}>{format(value)}</Txt>
      <IconButton icon={Plus} label={`${label} artır`} onPress={() => set(value + step)} ground={color.raised} tint={color.accent} />
    </View>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Panel>
      <View style={{ gap: 2 }}>
        <Txt v="heading">{title}</Txt>
        {note && <Txt v="small" c={color.muted}>{note}</Txt>}
      </View>
      {children}
    </Panel>
  );
}

const styles = themed(() => StyleSheet.create({
  input: {
    ...type.body, minHeight: 54, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.m, borderWidth: 1.5, borderColor: color.line,
    backgroundColor: color.card, color: color.ink, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  multiline: { minHeight: 104, textAlignVertical: 'top' },
  focused: { borderColor: color.accent },
  under: { flexDirection: 'row', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.card, justifyContent: 'center' },
  chipOn: { backgroundColor: color.ink, borderColor: color.ink },
  chipGlass: { backgroundColor: 'transparent', borderColor: 'transparent' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
}));
