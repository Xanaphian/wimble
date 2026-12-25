import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGlass } from '@/lib/appearance';
import { api, isDemo } from '@/lib/api';
import { useSession } from '@/lib/session';
import { signInWithApple, signInWithGoogle, signInWithPasskey } from '@/lib/signIn';
import { Ambient } from '@/ui/Ambient';
import { Button, TextButton } from '@/ui/Button';
import { Field } from '@/ui/forms';
import { Phone, ScanFace } from '@/ui/icons';
import { useAttempt } from '@/ui/Overlay';
import { FormScreen } from '@/ui/Screen';
import { color, themed, toneOf } from '@/ui/theme';
import { Curve } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

/** Logo aynı zamanda ürünün kendisi: bir masa, sandalyeler, biri konuşuyor. */
function Mark({ size }: { size: number }) {
  const seats = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * 2 * Math.PI - Math.PI / 2;
    return { x: 100 + 74 * Math.cos(a), y: 100 + 74 * Math.sin(a) };
  });
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Circle cx={seats[1]!.x} cy={seats[1]!.y} r={31} fill={color.accent} opacity={0.35} />
      {seats.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={20} fill={i === 1 ? color.accent : i === 4 ? color.ink : color.line} />)}
      <Circle cx={100} cy={100} r={40} fill={color.ink} />
    </Svg>
  );
}

const AppleMark = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24"><Path fill={color.ink} d="M12.152 6.896c-.948 0-2.415-1.078-3.960-1.040-2.040.027-3.910 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.090 1.013 1.454 2.208 3.090 3.792 3.039 1.520-.065 2.090-.987 3.935-.987 1.831 0 2.350.987 3.960.948 1.637-.026 2.676-1.480 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.220-4.857-.026-3.040 2.480-4.494 2.597-4.559-1.429-2.090-3.623-2.324-4.390-2.376-2-.156-3.675 1.090-4.610 1.090zM15.530 3.830c.843-1.012 1.400-2.427 1.245-3.830-1.207.052-2.662.805-3.532 1.818-.780.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></Svg>
);
const GoogleMark = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24">
    <Path fill="#4285F4" d="M22.560 12.250c0-.780-.070-1.530-.200-2.250H12v4.260h5.920c-.260 1.370-1.040 2.530-2.210 3.310v2.770h3.570c2.080-1.920 3.280-4.740 3.280-8.090z" />
    <Path fill="#34A853" d="M12 23c2.970 0 5.460-.980 7.280-2.660l-3.570-2.770c-.980.660-2.230 1.060-3.710 1.060-2.860 0-5.290-1.930-6.160-4.530H2.180v2.840C3.990 20.530 7.700 23 12 23z" />
    <Path fill="#FBBC05" d="M5.840 14.090c-.220-.660-.350-1.360-.350-2.090s.130-1.430.350-2.090V7.070H2.180C1.430 8.550 1 10.220 1 12s.430 3.450 1.180 4.930l2.850-2.220.810-.620z" />
    <Path fill="#EA4335" d="M12 5.380c1.620 0 3.060.560 4.210 1.640l3.150-3.150C17.450 2.090 14.970 1 12 1 7.700 1 3.990 3.470 2.180 7.070l3.660 2.840c.870-2.600 3.300-4.530 6.160-4.530z" />
  </Svg>
);

export default function Welcome() {
  const { signIn } = useSession();
  const attempt = useAttempt();
  const { top, bottom } = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, 480);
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
  const enter = (method?: () => Promise<string | null>) => run(async () => {
    const token = isDemo ? 'demo' : await method?.();
    if (token) await signIn(token);
  });
  const send = () => run(async () => {
    const sent = await api.requestCode(phone);
    setDevCode(sent.devCode);
    setCode('');
    setStep('code');
  });
  const verify = (value: string) => run(async () => signIn((await api.verifyCode(phone, value)).token));

  const cam = useGlass();
  if (step === 'welcome') {
    return (
      <View style={{ flex: 1, backgroundColor: color.ground }}>
      <Ambient />
      <ScrollView contentContainerStyle={[styles.welcome, { paddingBottom: bottom + 18 }]}>
        <View style={[styles.stage, { paddingTop: top + 24 }]}>
          <Mark size={190} />
          <Curve width={width} height={76} depth={52} shadow={24} glass={cam} tone={{ ...toneOf(null), card: color.ground, rim: color.card }} />
        </View>
        <View style={{ gap: 8 }}>
          <Txt v="hero" center style={{ fontSize: 60, lineHeight: 64, letterSpacing: -2.5 }}>Wimble</Txt>
          <Txt center c={color.muted} style={{ fontSize: 18, lineHeight: 25 }}>Bir masaya otur, sesini duyur, birini tanı.</Txt>
        </View>
        <View style={{ gap: 9 }}>
          <Button title="Hızlı giriş" kind="live" icon={ScanFace} onPress={() => enter(signInWithPasskey)} disabled={busy} />
          <Button title="Apple ile devam et" kind="quiet" mark={<AppleMark />} onPress={() => enter(signInWithApple)} disabled={busy} />
          <Button title="Google ile devam et" kind="quiet" mark={<GoogleMark />} onPress={() => enter(signInWithGoogle)} disabled={busy} />
          <Button title="Telefon numarasıyla devam et" kind="quiet" icon={Phone} onPress={() => (isDemo ? enter() : setStep('phone'))} disabled={busy} />
          <Txt v="small" c={color.muted} center style={{ marginTop: 6 }}>
            Devam ederek <Text role="link" style={styles.link} onPress={() => router.push('/kosullar')}>Koşullar</Text>’ı kabul edersin. Verilerini nasıl kullandığımız{' '}
            <Text role="link" style={styles.link} onPress={() => router.push('/gizlilik')}>Gizlilik Politikası</Text>’nda. Biri fotoğrafını mı kullanıyor?{' '}
            <Text role="link" style={styles.link} onPress={() => router.push('/fotografim')}>Bize bildir</Text>.
            {isDemo ? ' Önizlemede her düğme seni içeri alır; kişiler uydurma, sesler ve kameralar canlandırma.' : ' Wimble 18 yaş ve üzeri için.'}
          </Txt>
        </View>
      </ScrollView>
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

const styles = themed(() => StyleSheet.create({
  stage: { flex: 1, minHeight: 300, marginHorizontal: -24, paddingBottom: 84, alignItems: 'center', justifyContent: 'center', backgroundColor: color.raised },
  welcome: { flexGrow: 1, paddingHorizontal: 24, gap: 24 },
  link: { textDecorationLine: 'underline', color: color.ink },
  big: { fontSize: 24, lineHeight: 30, minHeight: 64, letterSpacing: 1 },
}));
