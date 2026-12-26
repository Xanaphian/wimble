import { ANYWHERE, DISTANCES, GENDERS, LIMITS, type Filters } from '@wimble/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toInput } from '@/features/profileForm';
import { CityMap } from '@/features/CityMap';
import { useGlass } from '@/lib/appearance';
import { api } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { Ambient } from '@/ui/Ambient';
import { Button, IconButton, TextButton, tinted } from '@/ui/Button';
import { Glass } from '@/ui/Glass';
import { haptic } from '@/ui/haptics';
import { Check, X } from '@/ui/icons';
import { useAttempt } from '@/ui/Overlay';
import { goBack } from '@/ui/Screen';
import { Slider } from '@/ui/Slider';
import { color, font, gutter, relief, themed } from '@/ui/theme';
import { Fade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

const Row = ({ title, value }: { title: string; value: string }) => (
  <View style={styles.row}><Txt v="label">{title}</Txt><Txt v="heading" c={color.accent} style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt></View>
);

/** Seçim yukarıda bir haritada ve tek cümlede görünür, aşağıda değiştirilir. */
export default function FiltersScreen() {
  const me = useMe();
  const { setMe } = useSession();
  const cam = useGlass();
  const attempt = useAttempt();
  const { top, bottom } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const width = Math.min(window.width, 480);
  // Kısa ekranda harita küçülür ki kaydırıcılar düğmenin altında kalmasın.
  const map = Math.max(170, Math.min(280, window.height - top - bottom - 490));
  const [form, setForm] = useState(() => toInput(me));
  const [busy, setBusy] = useState(false);
  const { filters } = form;
  const { interestedIn, minAge, maxAge, maxKm } = filters;
  const set = (patch: Partial<Filters>) => setForm({ ...form, filters: { ...filters, ...patch } });
  const save = async () => {
    setBusy(true);
    const saved = await attempt(() => api.saveProfile(form));
    setBusy(false);
    if (!saved) return;
    setMe(saved);
    goBack();
  };
  const anywhere = maxKm >= ANYWHERE;
  const far = (km: number) => (km >= ANYWHERE ? 'Sınırsız' : `${km} km`);
  // Kayıtlı uzaklık duraklardan biri değilse en yakını tutulur.
  const stop = DISTANCES.reduce((best, d, i) => (Math.abs(d - maxKm) < Math.abs(DISTANCES[best]! - maxKm) ? i : best), 0);
  const picked = GENDERS.filter((g) => interestedIn.includes(g.id)).map((g) => g.plural.toLocaleLowerCase('tr'));
  const who = picked.length === GENDERS.length ? 'herkes' : picked.join(' ve ');
  const ages = minAge === LIMITS.minAge && maxAge === LIMITS.maxAge ? 'her yaştan' : `${minAge}–${maxAge} yaş arası`;
  return (
    <View style={{ flex: 1, backgroundColor: color.ground }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <CityMap width={width} height={top + map} top={top} district={form.district} photo={me.photos[0]?.url ?? null} name={me.name} km={maxKm} onChange={(n) => set({ maxKm: n })} />
        <Txt v="title" center style={styles.sentence}>
          {who ? <><Txt style={styles.soft}>{anywhere ? 'Her yerden' : `${maxKm} km içinde`}, {ages}{'\n'}</Txt>{who}</> : 'Kimi görmek istediğini seç'}
        </Txt>
        <View style={[styles.sheet, { paddingBottom: bottom + 92 }]}>
          <Ambient />
          <View style={styles.tiles}>
            {GENDERS.map((g) => {
              const on = interestedIn.includes(g.id);
              return (
                <Pressable key={g.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={g.plural}
                  onPress={() => { haptic.select(); set({ interestedIn: on ? interestedIn.filter((i) => i !== g.id) : [...interestedIn, g.id] }); }}
                  style={({ pressed }) => [styles.tile, on ? styles.tileOn : styles.tileOff, { transform: [{ scale: pressed ? 0.96 : 1 }] }, cam && { backgroundColor: 'transparent', boxShadow: 'none' }]}>
                  {cam && <Glass radius={22} tint={on ? tinted(color) : undefined} />}
                  <View style={[styles.tick, on && (cam ? { backgroundColor: color.accent, borderColor: color.accent } : { backgroundColor: color.onAccent, borderColor: color.onAccent })]}>{on && <Check size={13} color={cam ? color.onAccent : color.accent} strokeWidth={4} />}</View>
                  <Txt v="strong" c={on && !cam ? color.onAccent : color.ink} numberOfLines={1} style={{ fontSize: 14.5, letterSpacing: -0.3 }}>{g.plural.replace(' kişiler', '')}</Txt>
                </Pressable>
              );
            })}
          </View>
          <View>
            <Row title="Yaş" value={`${minAge} – ${maxAge}`} />
            <Slider label={['En küçük yaş', 'En büyük yaş']} value={[minAge, maxAge]} min={LIMITS.minAge} max={LIMITS.maxAge} gap={2} onChange={([a, b]) => set({ minAge: a!, maxAge: b! })} />
          </View>
          <View>
            <Row title="Uzaklık" value={far(maxKm)} />
            <Slider label={['En fazla uzaklık']} value={[stop]} min={0} max={DISTANCES.length - 1} format={(i) => far(DISTANCES[i]!)} onChange={([i]) => set({ maxKm: DISTANCES[i!]! })} />
          </View>
          <View><Txt v="small" c={color.muted}>Odalarda filtre yok, herkese açık.</Txt><View style={{ marginLeft: -12, alignSelf: 'flex-start' }}><TextButton title="Sıra nasıl belirleniyor?" onPress={() => router.push('/siralama')} /></View></View>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: bottom + 14 }]} pointerEvents="box-none"><Fade height={bottom + 118} color={color.card} /><Button title="Uygula" onPress={save} busy={busy} disabled={!interestedIn.length} /></View>
      <View style={{ position: 'absolute', left: 14, top: top + 8 }}><IconButton icon={X} label="Kapat" ground={color.raised} onPress={() => goBack()} /></View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  sentence: { fontSize: 24, lineHeight: 31, minHeight: 62, letterSpacing: -0.7, paddingHorizontal: gutter, marginTop: 4, marginBottom: 20 },
  soft: { fontFamily: font.body, fontSize: 24, lineHeight: 31, letterSpacing: -0.7, color: color.muted },
  sheet: { flexGrow: 1, overflow: 'hidden', backgroundColor: color.card, borderTopLeftRadius: 34, borderTopRightRadius: 34, padding: gutter, paddingTop: 22, gap: 18, boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.18), 0 -12px 28px rgba(0,0,0,0.2)' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, height: 82, borderRadius: 22, padding: 11, justifyContent: 'space-between' },
  tileOn: { backgroundColor: color.accent, ...relief },
  tileOff: { backgroundColor: color.ground, boxShadow: 'inset 0 1px 4px rgba(0,0,0,0.26)' },
  tick: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: gutter, paddingTop: 10 },
}));
