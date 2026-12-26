import { cityOf, countiesOf, DISTRICTS, inIstanbul, ISTANBUL_FIRST, placeName, type DistrictId } from '@wimble/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { TextButton } from '@/ui/Button';
import { Chips, Field } from '@/ui/forms';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** İl merkezine en yakın bu kadar ilçe durur, ötekiler istenince açılır. */
const FIRST = 11;
/** "IZMIR", "izmir" ve "İzmir" aynı yeri bulsun. */
const plain = (text: string) => text.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').trim();
const ISTANBUL = DISTRICTS.filter((d) => inIstanbul(d.id));
const nearest = (id: DistrictId) => {
  const home = DISTRICTS.find((d) => d.id === id)!;
  const far = (d: { lat: number; lng: number }) => Math.hypot(d.lat - home.lat, (d.lng - home.lng) * 0.77);
  return DISTRICTS.filter((d) => cityOf(d.id) === d).sort((a, b) => far(a) - far(b)).slice(0, 7);
};
function search(wanted: string) {
  const starts = (label: string) => Number(plain(label).startsWith(wanted));
  const found = DISTRICTS.filter((d) => plain(d.label).includes(wanted)).sort((a, b) => starts(b.label) - starts(a.label)).slice(0, 12);
  if (!found.length && wanted.length > 2 && 'istanbul'.startsWith(wanted)) return ISTANBUL;
  return found.map((d) => ({ id: d.id, label: placeName(d.id) }));
}

/** İstanbul'da semt ya da ilçe, büyük şehirlerde ilçe, başka yerde şehir. Yazmadan önce yakındakiler durur. */
export function PlacePicker({ value, empty, onChange }: { value: DistrictId; /** Henüz seçilmedi: yakındakiler durur, hiçbiri işaretli olmaz. */ empty?: boolean; onChange: (id: DistrictId) => void }) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const wanted = plain(query);
  const city = cityOf(value);
  const parts = city ? countiesOf(city.id) : ISTANBUL;
  const first = city ? FIRST : ISTANBUL_FIRST;
  // Seçili yer sonlardaysa da listede kalır.
  const shown = all ? parts : parts.filter((d, i) => i < first || d.id === value);
  const found = wanted ? search(wanted) : !city ? shown : parts.length ? [city, ...shown] : nearest(value);
  return (
    <View style={{ gap: 14 }}>
      <Field label="Başka bir şehir, ilçe ya da semt ara" value={query} onChangeText={setQuery} placeholder="Ankara, Bornova, Moda" autoCorrect={false} maxLength={30} />
      {found.length ? <Chips options={found} value={empty ? [] : [value]} max={1} onChange={([id]) => { if (id) { onChange(id); setQuery(''); setAll(false); } }} /> : <Txt c={color.muted}>Bu adla bir yer bulamadık. İlçe yerine şehrin adını dene.</Txt>}
      {!wanted && shown.length < parts.length && <View style={{ alignSelf: 'flex-start', marginLeft: -12, marginVertical: -6 }}><TextButton title={city ? `${city.label} ilçelerinin hepsi (${parts.length})` : `İstanbul’un hepsi (${parts.length})`} onPress={() => setAll(true)} /></View>}
      {!wanted && city?.id === value && parts.length > 0 && <Txt v="small" c={color.muted}>İlçeni seçersen uzaklıklar daha doğru çıkar. Seçmezsen yalnızca {city.label} görünür.</Txt>}
    </View>
  );
}
