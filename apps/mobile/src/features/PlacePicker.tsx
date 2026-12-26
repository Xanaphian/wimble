import { DISTRICTS, inIstanbul, type DistrictId } from '@wimble/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { Chips, Field } from '@/ui/forms';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** "IZMIR", "izmir" ve "İzmir" aynı yeri bulsun. */
const plain = (text: string) => text.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').trim();
const nearest = (id: DistrictId) => {
  const home = DISTRICTS.find((d) => d.id === id)!;
  const far = (d: { lat: number; lng: number }) => Math.hypot(d.lat - home.lat, (d.lng - home.lng) * 0.77);
  return DISTRICTS.filter((d) => !inIstanbul(d.id)).sort((a, b) => far(a) - far(b)).slice(0, 7);
};

/** İstanbul'da semt, başka yerde şehir. Yazmadan önce yakındakiler durur. */
export function PlacePicker({ value, empty, onChange }: { value: DistrictId; /** Henüz seçilmedi: yakındakiler durur, hiçbiri işaretli olmaz. */ empty?: boolean; onChange: (id: DistrictId) => void }) {
  const [query, setQuery] = useState('');
  const wanted = plain(query);
  const found = wanted
    ? DISTRICTS.filter((d) => plain(d.label).includes(wanted)).sort((a, b) => Number(plain(b.label).startsWith(wanted)) - Number(plain(a.label).startsWith(wanted))).slice(0, 12)
    : wanted === '' && inIstanbul(value) ? DISTRICTS.filter((d) => inIstanbul(d.id)) : nearest(value);
  return (
    <View style={{ gap: 14 }}>
      <Field label="Başka bir şehir ya da semt ara" value={query} onChangeText={setQuery} placeholder="Ankara, İzmir, Moda" autoCorrect={false} maxLength={30} />
      {found.length ? <Chips options={found} value={empty ? [] : [value]} max={1} onChange={([id]) => { if (id) { onChange(id); setQuery(''); } }} /> : <Txt c={color.muted}>Bu adla bir yer bulamadık. İlçe yerine şehrin adını dene.</Txt>}
    </View>
  );
}
