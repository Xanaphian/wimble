import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, isDemo } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, TextButton } from '@/ui/Button';
import { Field } from '@/ui/forms';
import { useAttempt } from '@/ui/Overlay';
import { FormScreen } from '@/ui/Screen';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** Logo aynı zamanda ürünün kendisi: bir masa, sandalyeler, biri konuşuyor. */
function Mark({ size }: { size: number }) {
  const seats = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * 2 * Math.PI - Math.PI / 2;
    return { x: 100 + 74 * Math.cos(a), y: 100 + 74 * Math.sin(a) };
  });
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Circle cx={seats[1]!.x} cy={seats[1]!.y} r={31} fill={color.pistachio} opacity={0.35} />
      {seats.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={20} fill={i === 1 ? color.pistachio : i === 4 ? '#fff' : '#8E0D31'} />)}
      <Circle cx={100} cy={100} r={40} fill="#fff" />
    </Svg>
  );
}

export default function Welcome() {
  const { signIn } = useSession();
  const attempt = useAttempt();
  const { top, bottom } = useSafeAreaInsets();
  const [step, setStep] = useState<'welcome' | 'phone' | 'code'>('welcome');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string>();
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    await attempt(work);
    setBusy(false);
  };
  const send = () => run(async () => {
    const sent = await api.requestCode(phone);
    setDevCode(sent.devCode);
    setCode('');
    setStep('code');
  });
  const verify = (value: string) => run(async () => signIn((await api.verifyCode(phone, value)).token));

  if (step === 'welcome') {
    return (
      <View style={[styles.welcome, { paddingTop: top + 24, paddingBottom: bottom + 22 }]}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Mark size={270} /></View>
        <View style={{ gap: 12 }}>
          <Txt v="hero" c="#fff" style={{ fontSize: 58, lineHeight: 58 }}>Wimble</Txt>
          <Txt v="title" c="#fff" style={{ fontSize: 26, lineHeight: 31 }}>Bir masaya otur, sesini duyur, birini tanı.</Txt>
        </View>
        <View style={{ gap: 14 }}>
          <Button title={isDemo ? 'Önizlemeye gir' : 'Telefonla devam et'} kind="live"
            onPress={() => (isDemo ? void run(() => signIn('demo')) : setStep('phone'))} busy={busy} />
          <Txt v="small" c="#FBD9E3" center>
            {isDemo ? 'Kişiler uydurma, sesler canlandırma. Yazdıkların cihazından çıkmaz.' : 'Wimble 18 yaş ve üzeri için.'}
          </Txt>
        </View>
      </View>
    );
  }
  if (step === 'phone') {
    return (
      <FormScreen title="Numaran kaç?" note="Sana 6 haneli bir kod göndereceğiz. Numaranı kimse görmez." onBack={() => setStep('welcome')}
        footer={<Button title="Kod gönder" onPress={send} busy={busy} disabled={phone.replace(/\D/g, '').length < 10} />}>
        <Field label="Telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="5XX XXX XX XX" autoFocus onSubmitEditing={send} style={styles.big} />
      </FormScreen>
    );
  }
  return (
    <FormScreen title="Kodu yaz" note={`${phone} numarasına gönderdik.`} onBack={() => setStep('phone')}
      footer={<Button title="Giriş yap" onPress={() => verify(code)} busy={busy} disabled={code.length !== 6} />}>
      <View style={{ gap: 10 }}>
        <Field label="6 haneli kod" value={code} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} autoFocus style={styles.big}
          hint={devCode ? `Geliştirme modu: kodun ${devCode}` : undefined}
          onChangeText={(v) => {
            const next = v.replace(/\D/g, '');
            setCode(next);
            if (next.length === 6 && !busy) void verify(next);
          }} />
        <View style={{ alignItems: 'flex-start', marginLeft: -12 }}><TextButton title="Yeni kod gönder" onPress={send} disabled={busy} /></View>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  welcome: { flex: 1, backgroundColor: color.cherry, paddingHorizontal: 24, gap: 34 },
  big: { fontSize: 24, lineHeight: 30, minHeight: 64, letterSpacing: 1 },
});
