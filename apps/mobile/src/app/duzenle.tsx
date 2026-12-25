import { LIMITS } from '@wimble/shared';
import { useState } from 'react';
import { BioField, DistrictPicker, GenderPicker, IntentPicker, InterestPicker, PhotoGrid, PromptEditor, toInput } from '@/features/profileForm';
import { api } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { Field, Section } from '@/ui/forms';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { FormScreen, goBack } from '@/ui/Screen';

export default function EditProfile() {
  const me = useMe();
  const { setMe } = useSession();
  const { toast } = useOverlay();
  const attempt = useAttempt();
  const [form, setForm] = useState(() => toInput(me));
  const [busy, setBusy] = useState(false);
  const props = { value: form, onChange: (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch })) };
  const ready = form.name.trim().length >= 2 && form.prompts.every((p) => p.answer.trim());
  const save = async () => {
    setBusy(true);
    const saved = await attempt(() => api.saveProfile(form));
    setBusy(false);
    if (!saved) return;
    setMe(saved);
    toast('Profilin güncellendi.');
    goBack();
  };
  return (
    <FormScreen title="Profilini düzenle" footer={<Button title="Kaydet" onPress={save} busy={busy} disabled={!ready} />}>
      <Section title="Fotoğraflar" note="Fotoğraf değişiklikleri hemen kaydedilir."><PhotoGrid /></Section>
      <Field label="Adın" value={form.name} onChangeText={(name) => props.onChange({ name })} maxLength={30} />
      <BioField {...props} />
      <Section title="Sorular"><PromptEditor {...props} /></Section>
      <Section title="Aradığın"><IntentPicker {...props} /></Section>
      <Section title="İlgi alanların" note={`En fazla ${LIMITS.maxInterests} tane.`}><InterestPicker {...props} /></Section>
      <Section title="Semtin"><DistrictPicker {...props} /></Section>
      <Section title="Sen"><GenderPicker {...props} /></Section>
    </FormScreen>
  );
}
