import { ageFrom, LIMITS } from '@wimble/shared';
import { useRef, useState } from 'react';
import { type TextInputInstance, View } from 'react-native';
import { BioField, DistrictPicker, GenderPicker, IntentPicker, InterestedInPicker, InterestPicker, PhotoGrid, PromptEditor, toInput } from '@/features/profileForm';
import { api } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { Field, Section } from '@/ui/forms';
import { useAttempt } from '@/ui/Overlay';
import { FormScreen } from '@/ui/Screen';
import { color } from '@/ui/theme';

function parseDate(day: string, month: string, year: string): string | null {
  if (!/^\d{4}$/.test(year) || !+day || !+month) return null;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // 31 Şubat gibi tarihler Date içinde kayar, geri çevirince yakalanır.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) && date < new Date() ? iso : null;
}

export default function Onboarding() {
  const me = useMe();
  const { setMe, signOut } = useSession();
  const attempt = useAttempt();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(() => toInput(me));
  const [[day, month, year], setDate] = useState(['', '', '']);
  const monthRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);
  // Sunucudaki ilk değerler kişinin seçimi değildir.
  const [chosen, setChosen] = useState({ gender: false, district: false });
  const change = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setChosen((c) => ({ gender: c.gender || !!patch.gender, district: c.district || !!patch.district }));
  };
  const props = { value: form, onChange: change };

  const birthdate = parseDate(day!, month!, year!);
  const age = birthdate ? ageFrom(birthdate) : null;
  const tooYoung = age !== null && age < LIMITS.minAge;
  const dateHint = tooYoung ? 'Wimble 18 yaş ve üzeri için.' : age !== null ? `${age} yaşındasın. Sonradan değiştirilemez.` : 'Profilinde yalnızca yaşın görünür.';

  const steps = [
    {
      title: 'Önce tanışalım', ready: form.name.trim().length >= 2 && age !== null && !tooYoung && age <= LIMITS.maxAge,
      body: (
        <>
          <Field label="Adın" value={form.name} onChangeText={(name) => change({ name })} maxLength={30} autoComplete="given-name" placeholder="Profilinde görünecek" />
          <Section title="Doğum tarihin" note={dateHint}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="Gün" value={day} keyboardType="number-pad" maxLength={2} placeholder="02" onChangeText={(v) => { setDate([v, month!, year!]); if (v.length === 2) monthRef.current?.focus(); }} /></View>
              <View style={{ flex: 1 }}><Field ref={monthRef} label="Ay" value={month} keyboardType="number-pad" maxLength={2} placeholder="04" onChangeText={(v) => { setDate([day!, v, year!]); if (v.length === 2) yearRef.current?.focus(); }} /></View>
              <View style={{ flex: 1.5 }}><Field ref={yearRef} label="Yıl" value={year} keyboardType="number-pad" maxLength={4} placeholder="1998" onChangeText={(v) => setDate([day!, month!, v])} /></View>
            </View>
          </Section>
        </>
      ),
    },
    {
      title: 'Kimi arıyorsun?', ready: chosen.gender && form.filters.interestedIn.length > 0,
      body: (
        <>
          <Section title="Sen"><GenderPicker {...props} empty={!chosen.gender} /></Section>
          <Section title="Görmek istediklerin" note="Birden fazla seçebilirsin."><InterestedInPicker {...props} /></Section>
          <Section title="Aradığın"><IntentPicker {...props} /></Section>
        </>
      ),
    },
    { title: 'Fotoğrafların', note: 'En az bir tane. Yüzünün net göründüğü bir fotoğrafla başla.', ready: me.photos.some((p) => p.status !== 'rejected'), body: <PhotoGrid /> },
    { title: 'Neredesin?', note: 'Konumunu almıyoruz. İnsanlar yalnızca seçtiğin semti, ilçeyi ya da şehri görür.', ready: chosen.district, body: <DistrictPicker {...props} empty={!chosen.district} /> },
    { title: 'Neleri seversin?', note: `En fazla ${LIMITS.maxInterests} tane.`, ready: true, body: <InterestPicker {...props} /> },
    {
      title: 'Söze sen başla', note: 'Buradaki cevaplar ilk mesajı kolaylaştırır.', ready: form.prompts.every((p) => p.answer.trim()),
      body: <><PromptEditor {...props} /><BioField {...props} /></>,
    },
  ];
  const current = steps[step]!;
  const last = step === steps.length - 1;

  const next = async () => {
    if (!last) return setStep(step + 1);
    setBusy(true);
    const saved = await attempt(() => api.saveProfile({ ...form, birthdate: birthdate! }));
    if (saved) setMe(saved);
    setBusy(false);
  };

  return (
    <View style={{ flex: 1 }} key={step}>
      <FormScreen title={current.title} note={current.note} onBack={() => (step ? setStep(step - 1) : void signOut())}
        footer={
          <View style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`${steps.length} adımdan ${step + 1}.`}>
              {steps.map((s, i) => <View key={s.title} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? color.accent : color.line }} />)}
            </View>
            <Button title={last ? 'Wimble’a gir' : 'Devam et'} onPress={next} disabled={!current.ready} busy={busy} />
          </View>
        }>
        {current.body}
      </FormScreen>
    </View>
  );
}
