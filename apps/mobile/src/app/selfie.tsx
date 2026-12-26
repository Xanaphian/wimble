import { POSES } from '@wimble/shared';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { View } from 'react-native';
import { api, type PickedPhoto } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { BadgeCheck, Camera } from '@/ui/icons';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Panel } from '@/ui/Panel';
import { Photo } from '@/ui/Photo';
import { FormScreen } from '@/ui/Screen';
import { color, radius } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** Selfie'yi bir insan profil fotoğraflarıyla karşılaştırır. Karar verilince selfie silinir. */
export default function Selfie() {
  const me = useMe();
  const { setMe } = useSession();
  const { toast } = useOverlay();
  const attempt = useAttempt();
  const [pose] = useState(() => POSES[Math.floor(Math.random() * POSES.length)]!);
  const [shot, setShot] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const take = () => attempt(async () => {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return toast('Kamera izni kapalı. Telefonunun ayarlarından Wimble için aç.');
    const asset = (await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, quality: 0.9 })).assets?.[0];
    if (asset) setShot({ uri: asset.uri, mimeType: asset.mimeType, file: asset.file });
  });
  const send = async () => {
    setBusy(true);
    const next = await attempt(() => api.sendSelfie(shot!, pose.id));
    if (next) setMe(next);
    setBusy(false);
  };
  const open = !me.verified && me.selfie !== 'waiting';
  return (
    <FormScreen title="Selfie doğrulama" note={open ? 'Profilindeki kişinin sen olduğunu gösterir. Adının yanında bir onay işareti çıkar.' + (me.gender === 'woman' ? ' Yalnızca kadınlara açık odalar da bu onayla açılır.' : '') : undefined}
      footer={open ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button style={{ flex: 1 }} kind={shot ? 'quiet' : 'primary'} icon={Camera} title={shot ? 'Yeniden çek' : 'Selfie çek'} onPress={take} />
          {shot && <Button style={{ flex: 1 }} title="Gönder" busy={busy} onPress={send} />}
        </View>
      ) : undefined}>
      {me.verified && <Panel><BadgeCheck size={34} color={color.accent} strokeWidth={2.2} /><Txt v="heading">Profilin onaylı</Txt><Txt c={color.muted}>Yeni bir fotoğraf ekler ya da cinsiyetini değiştirirsen onayı yenilemen gerekir.</Txt></Panel>}
      {me.selfie === 'waiting' && !me.verified && <Panel><Txt v="heading">Selfie’n bize ulaştı</Txt><Txt c={color.muted}>Bir insan fotoğraflarınla karşılaştırıyor. Karar verilince selfie’n silinir.</Txt></Panel>}
      {open && (
        <>
          {me.selfie === 'rejected' && <Panel><Txt v="heading">Bu kez onaylayamadık</Txt><Txt c={color.muted}>Yüzün net görünsün ve istenen hareketi yap, yeniden bakalım.</Txt></Panel>}
          <Panel>
            <Txt v="small" c={color.muted}>Selfie’de şunu yap</Txt>
            <Txt v="title">{pose.label}</Txt>
          </Panel>
          {shot && <Photo url={shot.uri} name="Selfie’n" style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.l }} />}
          <Txt c={color.muted}>Selfie’ni yalnızca inceleyen kişi görür, profiline eklenmez. Karar verilince silinir. Yüz tanıma yazılımı kullanmıyoruz.</Txt>
        </>
      )}
    </FormScreen>
  );
}
