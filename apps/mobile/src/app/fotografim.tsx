import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { api, type PickedPhoto } from '@/lib/api';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/forms';
import { ImageUp } from '@/ui/icons';
import { useAttempt } from '@/ui/Overlay';
import { Panel } from '@/ui/Panel';
import { Photo } from '@/ui/Photo';
import { FormScreen } from '@/ui/Screen';
import { color, radius, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** Üye olmayan biri de fotoğrafının başkasınca kullanıldığını bildirebilir. */
export default function MyPhoto() {
  const attempt = useAttempt();
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [contact, setContact] = useState('');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const pick = async () => {
    const asset = (await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 })).assets?.[0];
    if (asset) setPhoto({ uri: asset.uri, mimeType: asset.mimeType, file: asset.file });
  };
  const send = async () => {
    setBusy(true);
    if (await attempt(() => api.claimPhoto(photo!, contact.trim(), detail.trim()))) setSent(true);
    setBusy(false);
  };
  return (
    <FormScreen title="Bu benim fotoğrafım" note="Biri fotoğrafını izinsiz kullanıyorsa bize bildir. Wimble hesabın olması gerekmez."
      footer={sent ? undefined : <Button title="Gönder" busy={busy} disabled={!photo || !/^\S+@\S+\.\S+$/.test(contact.trim())} onPress={send} />}>
      {sent ? <Panel><Txt v="heading">Başvurun bize ulaştı</Txt><Txt c={color.muted}>Aynı fotoğrafı kullanan profilleri arıyoruz. Bir insan bakacak ve sonucu e-postana yazacağız.</Txt></Panel> : (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Fotoğrafı değiştir' : 'Fotoğrafı seç'} onPress={pick} style={styles.pick}>
            {photo ? <Photo url={photo.uri} name="Seçtiğin fotoğraf" style={StyleSheet.absoluteFill} /> : <><ImageUp size={28} color={color.accent} strokeWidth={2.2} /><Txt v="label">Fotoğrafı seç</Txt></>}
          </Pressable>
          <Field label="E-posta adresin" value={contact} onChangeText={setContact} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={200} hint="Yalnızca sana sonucu yazmak için." />
          <Field label="Profil hakkında bildiklerin (isteğe bağlı)" value={detail} onChangeText={setDetail} multiline maxLength={1000} placeholder="Profildeki ad, yaş ya da semt" />
        </>
      )}
    </FormScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  pick: { height: 230, borderRadius: radius.l, overflow: 'hidden', backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center', gap: 8 },
}));
