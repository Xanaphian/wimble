import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useInbox } from '@/lib/inbox';
import { shareText } from '@/lib/share';
import { Button } from '@/ui/Button';
import { Chips, Field } from '@/ui/forms';
import { Phone, Share } from '@/ui/icons';
import { useOverlay } from '@/ui/Overlay';
import { Panel } from '@/ui/Panel';
import { FormScreen } from '@/ui/Screen';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const HOURS = ['12:00', '15:00', '18:00', '19:00', '20:00', '21:00'].map((h) => ({ id: h, label: h }));
const days = () => Array.from({ length: 6 }, (_, i) => {
  const day = new Date(Date.now() + i * 86_400_000);
  return { id: String(i), label: i === 0 ? 'Bugün' : i === 1 ? 'Yarın' : day.toLocaleDateString('tr-TR', { weekday: 'long' }), text: day.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }) };
});

/** Buluşma planını güvendiğin birine yollarsın. Plan bizde saklanmaz, yalnızca senin gönderdiğin mesajda kalır. */
export default function Meeting() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { toast } = useOverlay();
  const person = useInbox().matches?.find((m) => m.id === id)?.person;
  const [options] = useState(days);
  const [day, setDay] = useState('1');
  const [hour, setHour] = useState('19:00');
  const [place, setPlace] = useState('');
  const text = `${options[Number(day)]!.text}, saat ${hour}, ${place.trim() || '(yer)'}. Wimble’da tanıştığım ${person?.name ?? 'biriyle'}${person ? ` (${person.age}) ile` : ''} buluşuyorum. Üç saat içinde haber vermezsem beni ara.`;
  const send = async () => {
    const result = await shareText(text);
    if (result === 'copied') toast('Mesaj kopyalandı. Güvendiğin birine yapıştırıp gönder.');
    if (result === 'failed') toast('Paylaşma açılamadı. Mesajı elle kopyalayabilirsin.');
  };
  return (
    <FormScreen close title="Buluşma planı" note="Nereye, kiminle gittiğini güvendiğin biri de bilsin."
      footer={<Button icon={Share} title="Güvendiğin birine gönder" disabled={place.trim().length < 2} onPress={send} />}>
      <View style={{ gap: 9 }}><Txt v="small" c={color.muted}>Gün</Txt><Chips options={options} value={[day]} max={1} onChange={([d]) => d && setDay(d)} /></View>
      <View style={{ gap: 9 }}><Txt v="small" c={color.muted}>Saat</Txt><Chips options={HOURS} value={[hour]} max={1} onChange={([h]) => h && setHour(h)} /></View>
      <Field label="Yer" value={place} onChangeText={setPlace} maxLength={80} placeholder="Kalabalık bir kafe iyi bir başlangıç" />
      <Panel><Txt v="small" c={color.muted}>Gidecek mesaj</Txt><Txt selectable>{text}</Txt></Panel>
      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <Txt v="strong">İlk buluşmada</Txt>
        <Txt c={color.muted}>Kalabalık bir yerde buluş. Kendi aracınla ya da toplu taşımayla git, evini gösterme. Rahatsız olursan açıklama yapmadan kalkabilirsin.</Txt>
      </View>
      <Button kind="quiet" icon={Phone} title="Acil durumda 112’yi ara" onPress={() => void Linking.openURL('tel:112')} />
    </FormScreen>
  );
}
