import { LIMITS } from '@wimble/shared';
import { ArrowUp } from '@/ui/icons';
import { useState, type Ref } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';
import { RoundButton } from './Button';
import { color, type } from './theme';

/** Mesaj kutusu. Gönderim başarısızsa yazı kutuda kalır. */
export function Composer({ onSend, dark, placeholder, value, onChange, ref }: {
  onSend: (text: string) => Promise<boolean>; dark?: boolean; placeholder: string; value: string; onChange: (v: string) => void; ref?: Ref<TextInputInstance>;
}) {
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const text = value.trim();
    if (!text || busy) return;
    setBusy(true);
    if (await onSend(text)) onChange('');
    setBusy(false);
  };
  return (
    <View style={styles.row}>
      <TextInput
        ref={ref} value={value} onChangeText={onChange} multiline rows={1} maxLength={LIMITS.message} placeholder={placeholder} accessibilityLabel={placeholder}
        placeholderTextColor={dark ? color.nightMuted : '#A98796'} selectionColor={dark ? color.pistachio : color.cherry}
        onKeyPress={(e) => {
          const key = e.nativeEvent as unknown as KeyboardEvent;
          if (Platform.OS === 'web' && key.key === 'Enter' && !key.shiftKey) {
            e.preventDefault();
            void send();
          }
        }}
        style={[styles.input, dark ? { backgroundColor: color.nightRaised, color: '#fff' } : { backgroundColor: color.card, borderColor: color.line, borderWidth: 2 }]}
      />
      <RoundButton icon={ArrowUp} label="Gönder" size={46} kind={dark ? 'live' : 'primary'} disabled={!value.trim() || busy} onPress={send} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 9 },
  input: { ...type.body, flex: 1, minHeight: 48, maxHeight: 120, borderRadius: 24, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
});
