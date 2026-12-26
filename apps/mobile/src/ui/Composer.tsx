import { LIMITS } from '@wimble/shared';
import { ArrowUp } from '@/ui/icons';
import { useRef, useState, type Ref } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';
import { useTone } from './tone';
import { RoundButton } from './Button';
import { alpha, type } from './theme';

/** Mesaj kutusu. Gönderim başarısızsa yazı kutuda kalır. */
export function Composer({ onSend, live, placeholder, value, onChange, ref }: {
  onSend: (text: string) => Promise<boolean>; live?: boolean; placeholder: string; value: string; onChange: (v: string) => void; ref?: Ref<TextInputInstance>;
}) {
  const tone = useTone();
  const [busy, setBusy] = useState(false);
  const latest = useRef(value);
  latest.current = value;
  const send = async () => {
    const sent = value;
    const text = sent.trim();
    if (!text || busy) return;
    setBusy(true);
    // Gönderim sürerken yazılanlar silinmez.
    if (await onSend(text)) onChange(latest.current.startsWith(sent) ? latest.current.slice(sent.length) : latest.current);
    setBusy(false);
  };
  return (
    <View style={styles.row}>
      <TextInput
        ref={ref} value={value} onChangeText={onChange} multiline rows={1} maxLength={LIMITS.message} placeholder={placeholder} accessibilityLabel={placeholder}
        placeholderTextColor={tone.muted} selectionColor={tone.accent}
        onKeyPress={(e) => {
          const key = e.nativeEvent as unknown as KeyboardEvent;
          if (Platform.OS === 'web' && key.key === 'Enter' && !key.shiftKey) {
            e.preventDefault();
            void send();
          }
        }}
        style={[styles.input, { backgroundColor: alpha(tone.raised, 0.8), color: tone.ink, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)' }]}
      />
      <RoundButton icon={ArrowUp} label="Gönder" size={46} kind={live ? 'live' : 'primary'} disabled={!value.trim() || busy} onPress={send} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 9 },
  input: { ...type.body, flex: 1, minHeight: 48, maxHeight: 120, borderRadius: 24, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', fieldSizing: 'content' } as object) : null) },
});
