import { EVIDENCE_DAYS } from '@wimble/shared';
import { ActivityIndicator, View } from 'react-native';
import { useSafety } from '@/features/useSafety';
import { api } from '@/lib/api';
import { longDate } from '@/lib/format';
import { useResource } from '@/lib/useResource';
import { Button } from '@/ui/Button';
import { Avatar } from '@/ui/Photo';
import { Empty, FormScreen } from '@/ui/Screen';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** Biten sohbetler: karşı taraf eşleşmeyi kaldırsa bile buradan şikâyet edilebilir. */
export default function Ended() {
  const { data, error, refresh } = useResource(api.endedMatches, ['unmatch']);
  const safety = useSafety();
  return (
    <FormScreen title="Biten sohbetler" note={`Biri eşleşmeyi kaldırsa bile ${EVIDENCE_DAYS} gün boyunca onu şikâyet edebilirsin. Sonra kayıtlar silinir.`}>
      {!data && !error && <ActivityIndicator color={color.ink} />}
      {!data && error && <Empty title="Liste açılamadı" text={error} action={<Button title="Yeniden dene" onPress={refresh} />} />}
      {data?.length === 0 && <Txt c={color.muted}>Son {EVIDENCE_DAYS} günde biten sohbetin yok.</Txt>}
      {data?.map((m) => (
        <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar url={m.person.photo} name={m.person.name} size={54} />
          <View style={{ flex: 1 }}>
            <Txt v="label">{m.person.name}</Txt>
            <Txt v="small" c={color.muted}>{longDate(m.endedAt)} tarihinde bitti</Txt>
          </View>
          {m.reported
            ? <Txt v="small" c={color.muted}>Şikâyet ettin</Txt>
            : <Button compact kind="quiet" title="Şikâyet et" onPress={() => safety(m.person, () => void refresh())[0]!.onPress()} />}
        </View>
      ))}
    </FormScreen>
  );
}
