import { NOTICE_KINDS, type NoticeSettings } from '@wimble/shared';
import { useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { api } from '@/lib/api';
import { askForNotices, usePushState } from '@/lib/notices';
import { push } from '@/lib/push';
import { useResource } from '@/lib/useResource';
import { Button } from '@/ui/Button';
import { useAttempt } from '@/ui/Overlay';
import { Panel } from '@/ui/Panel';
import { Empty, FormScreen } from '@/ui/Screen';
import { color } from '@/ui/theme';
import { Toggle } from '@/ui/Toggle';
import { Txt } from '@/ui/Txt';

/** Hangi bildirimlerin geleceği. Seçimler hesapta durur, izin ise telefonun kendisindedir. */
export default function Notices() {
  const state = usePushState();
  const attempt = useAttempt();
  const { data, error, refresh, setData } = useResource(api.notices);
  // Art arda dokunuşlarda yalnızca son isteğin yanıtı geçerlidir.
  const turn = useRef(0);
  const save = async (next: NoticeSettings) => {
    const mine = ++turn.current;
    const before = data;
    setData(next);
    const saved = await attempt(() => api.saveNotices(next));
    if (mine === turn.current) setData(saved ?? before);
  };
  return (
    <FormScreen title="Bildirimler">
      {state === 'ask' && (
        <Panel>
          <View style={{ gap: 2 }}><Txt v="heading">Bu telefonda kapalı</Txt><Txt c={color.muted}>Açmazsan aşağıda seçtiklerin gelmez.</Txt></View>
          <Button title="Bildirimleri aç" onPress={() => void askForNotices()} />
        </Panel>
      )}
      {state === 'denied' && (
        <Panel>
          <View style={{ gap: 2 }}><Txt v="heading">İzin kapalı</Txt><Txt c={color.muted}>Telefonunun ayarlarından Wimble’a bildirim izni ver.</Txt></View>
          <Button title="Telefon ayarlarını aç" onPress={() => void push.openSettings()} />
        </Panel>
      )}
      {state === 'unsupported' && <Txt c={color.muted}>Bildirimler burada gelmiyor. Seçimlerin, bildirim gelen telefonunda geçerli olur.</Txt>}
      {!data && !error && <ActivityIndicator color={color.ink} />}
      {!data && error && <Empty title="Ayarlar açılamadı" text={error} action={<Button title="Yeniden dene" onPress={refresh} />} />}
      {data && (
        <>
          <Panel>
            {NOTICE_KINDS.map(({ id, label, text }) => (
              <Toggle key={id} label={label} note={text} on={data.on.includes(id)} onChange={(on) => void save({ ...data, on: on ? [...data.on, id] : data.on.filter((k) => k !== id) })} />
            ))}
          </Panel>
          <Panel>
            <Toggle label="Mesajın metni görünsün" note="Kapalıyken yalnızca kimin yazdığı görünür." on={data.showText} onChange={(showText) => void save({ ...data, showText })} />
          </Panel>
          <Txt v="small" c={color.muted}>Selfie doğrulamanın ve itirazının sonucu her zaman bildirilir.</Txt>
        </>
      )}
    </FormScreen>
  );
}
