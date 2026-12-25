import { LIMITS, type Filters } from '@wimble/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { InterestedInPicker, toInput } from '@/features/profileForm';
import { api } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { Section, Stepper } from '@/ui/forms';
import { useAttempt } from '@/ui/Overlay';
import { FormScreen, goBack } from '@/ui/Screen';

export default function FiltersScreen() {
  const me = useMe();
  const { setMe } = useSession();
  const attempt = useAttempt();
  const [form, setForm] = useState(() => toInput(me));
  const [busy, setBusy] = useState(false);
  const { filters } = form;
  const set = (patch: Partial<Filters>) => setForm({ ...form, filters: { ...filters, ...patch } });
  const save = async () => {
    setBusy(true);
    const saved = await attempt(() => api.saveProfile(form));
    setBusy(false);
    if (!saved) return;
    setMe(saved);
    goBack();
  };
  return (
    <FormScreen close title="Kimi göreceğin" note="Keşfet için geçerli. Odalarda herkes aynı masaya oturabilir." footer={<Button title="Uygula" onPress={save} busy={busy} disabled={!filters.interestedIn.length} />}>
      <Section title="Kimler"><InterestedInPicker value={form} onChange={(p) => setForm({ ...form, ...p })} /></Section>
      <Section title="Yaş">
        <View style={{ gap: 10 }}>
          <Stepper label="En küçük" value={filters.minAge} min={LIMITS.minAge} max={filters.maxAge} onChange={(minAge) => set({ minAge })} />
          <Stepper label="En büyük" value={filters.maxAge} min={filters.minAge} max={LIMITS.maxAge} onChange={(maxAge) => set({ maxAge })} />
        </View>
      </Section>
      <Section title="Uzaklık" note="Seçtiğin semtin merkezinden ölçülür.">
        <Stepper label="En fazla" value={filters.maxKm} min={5} max={100} step={5} format={(n) => `${n} km`} onChange={(maxKm) => set({ maxKm })} />
      </Section>
    </FormScreen>
  );
}
