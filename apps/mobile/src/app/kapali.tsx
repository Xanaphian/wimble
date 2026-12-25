import { LIMITS, RULES } from '@wimble/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { longDate } from '@/lib/format';
import { useMe, useSession } from '@/lib/session';
import { Button, TextButton } from '@/ui/Button';
import { Field } from '@/ui/forms';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Panel } from '@/ui/Panel';
import { FormScreen } from '@/ui/Screen';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** Hesabı kapatılan kişi hangi kural yüzünden olduğunu görür ve bir dokunuşla itiraz eder. */
export default function Closed() {
  const { closed } = useMe();
  const { setMe, signOut, deleteAccount } = useSession();
  const { sheet } = useOverlay();
  const attempt = useAttempt();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!closed) return null;
  const rule = RULES[closed.rule];
  const appeal = async () => {
    setBusy(true);
    await attempt(async () => { await api.appeal(note.trim()); setMe(await api.me()); });
    setBusy(false);
  };
  return (
    <FormScreen title="Hesabın kapatıldı" bare footer={closed.appeal === 'none' ? <Button title="İtiraz et" busy={busy} onPress={appeal} /> : undefined}>
      <Panel>
        <Txt v="heading">{rule.title}</Txt>
        <Txt>{rule.text}</Txt>
        <Txt v="small" c={color.muted}>{longDate(closed.at)} tarihinde kapatıldı. Profilin kimseye görünmüyor.</Txt>
      </Panel>
      {closed.appeal === 'none' && (
        <View style={{ gap: 12 }}>
          <Txt c={color.muted}>Yanlış olduğunu düşünüyorsan itiraz et. Kararı bir insan yeniden inceler.</Txt>
          <Field label="Eklemek istediğin bir şey var mı? (isteğe bağlı)" value={note} onChangeText={setNote} maxLength={LIMITS.appeal} multiline counter />
        </View>
      )}
      {closed.appeal === 'waiting' && <Panel><Txt v="heading">İtirazın bize ulaştı</Txt><Txt c={color.muted}>Bir insan inceliyor. Karar çıkınca burada göreceksin.</Txt></Panel>}
      {closed.appeal === 'rejected' && <Panel><Txt v="heading">Karar değişmedi</Txt><Txt c={color.muted}>İtirazını inceledik ve hesabı kapalı tutmaya karar verdik.</Txt></Panel>}
      <View style={{ alignItems: 'flex-start', marginLeft: -12 }}>
        <TextButton title="Çıkış yap" tint={color.ink} onPress={() => void signOut()} />
        <TextButton title="Hesabımı ve bilgilerimi sil" tint={color.danger} onPress={() => sheet({
          title: 'Hesabın silinsin mi?', text: 'Fotoğrafların, eşleşmelerin ve mesajların silinir. Bu işlem geri alınamaz.',
          actions: [{ label: 'Hesabımı kalıcı olarak sil', danger: true, onPress: () => attempt(deleteAccount) }],
        })} />
      </View>
    </FormScreen>
  );
}
