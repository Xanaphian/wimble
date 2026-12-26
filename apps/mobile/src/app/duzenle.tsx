import { LIMITS } from '@wimble/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { BioField, DistrictPicker, GenderPicker, IntentPicker, InterestPicker, PhotoGrid, PromptEditor, toInput } from '@/features/profileForm';
import { completeness } from '@/features/completeness';
import { Progress } from '@/features/Progress';
import { api } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { Field, Section } from '@/ui/forms';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Mic } from '@/ui/icons';
import { Panel } from '@/ui/Panel';
import { FormScreen, goBack } from '@/ui/Screen';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

export default function EditProfile() {
  const me = useMe();
  const { setMe } = useSession();
  const { toast } = useOverlay();
  const attempt = useAttempt();
  const [form, setForm] = useState(() => toInput(me));
  const [busy, setBusy] = useState(false);
  const props = { value: form, onChange: (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch })) };
  const ready = form.name.trim().length >= 2 && form.prompts.every((p) => p.answer.trim());
  const { percent, next } = completeness({ ...form, photos: me.photos });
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
      <Panel style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Progress percent={percent} size={58} />
        <View style={{ flex: 1 }}><Txt v="strong">{next ?? 'Profilin tamam'}</Txt><Txt v="small" c={color.muted}>{next ? 'Dolu profil, konuşacak konu demek.' : 'Eline sağlık, her şey dolu.'}</Txt></View>
      </Panel>
      <Section title="Fotoğraflar" note="Fotoğraf değişiklikleri hemen kaydedilir."><PhotoGrid /></Section>
      <Section title="Sesli tanıtım" note={me.voiceIntro ? `Profilinde ${me.voiceIntro.seconds} saniyelik kaydın var.` : 'İstersen kendini birkaç saniyede sesinle anlat.'}>
        <Button title={me.voiceIntro ? 'Dinle ya da değiştir' : 'Kaydet'} kind="quiet" icon={Mic} height={48} onPress={() => router.push('/ses')} />
      </Section>
      <Section title="Hakkında">
        <Field label="Adın" value={form.name} onChangeText={(name) => props.onChange({ name })} maxLength={30} />
        <BioField {...props} />
      </Section>
      <Section title="Sorular"><PromptEditor {...props} /></Section>
      <Section title="Aradığın"><IntentPicker {...props} /></Section>
      <Section title="İlgi alanların" note={`${form.interests.length}/${LIMITS.maxInterests} seçtin.`}><InterestPicker {...props} /></Section>
      <Section title="Bulunduğun yer"><DistrictPicker {...props} /></Section>
      <Section title="Sen"><GenderPicker {...props} /></Section>
    </FormScreen>
  );
}
