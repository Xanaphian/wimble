import { PLUS_PACKS, type PlusPackId } from '@wimble/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { api } from '@/lib/api';
import { longDate } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useMe, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { Check } from '@/ui/icons';
import { haptic } from '@/ui/haptics';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Panel } from '@/ui/Panel';
import { FormScreen, goBack } from '@/ui/Screen';
import { color, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** Tek seferlik paketler. Bitiş günü baştan yazar, hiçbir şey kendiliğinden yenilenmez. */
export default function Plus() {
  const me = useMe();
  const { setMe } = useSession();
  const { refreshLikes } = useInbox();
  const { toast } = useOverlay();
  const attempt = useAttempt();
  const [pack, setPack] = useState<PlusPackId>('month');
  const [busy, setBusy] = useState(false);
  const start = me.plusUntil ? Date.parse(me.plusUntil) : Date.now();
  const ends = (days: number) => longDate(new Date(start + days * 86_400_000).toISOString());
  const buy = async () => {
    setBusy(true);
    const next = await attempt(() => api.buyPlus(pack));
    setBusy(false);
    if (!next) return;
    setMe(next);
    await refreshLikes();
    toast(`Wimble Plus ${longDate(next.plusUntil!)} gününe kadar açık.`);
    goBack();
  };
  return (
    <FormScreen close title="Wimble Plus" note="Seni beğenen ve süper beğenen herkesi beklemeden görürsün."
      footer={<Button title={me.plusUntil ? 'Süreyi uzat' : 'Paketi al'} busy={busy} onPress={buy} />}>
      {me.plusUntil && <Panel><Txt v="strong">{longDate(me.plusUntil)} gününe kadar açık</Txt></Panel>}
      <Panel style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
        <View accessibilityRole="radiogroup">
          {PLUS_PACKS.map((p, i) => {
            const on = p.id === pack;
            return (
              <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${p.label}, ${ends(p.days)} günü biter`} onPress={() => { haptic.select(); setPack(p.id); }}
                style={[styles.pack, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.line }]}>
                <View style={{ flex: 1 }}>
                  <Txt v="heading">{p.label}</Txt>
                  <Txt v="small" c={color.muted}>{ends(p.days)} günü biter</Txt>
                </View>
                <View style={[styles.mark, { borderColor: on ? color.accent : color.line, backgroundColor: on ? color.accent : 'transparent' }]}>{on && <Check size={17} color={color.onAccent} strokeWidth={3.2} />}</View>
              </Pressable>
            );
          })}
        </View>
      </Panel>
      <View style={{ gap: 4, paddingHorizontal: 4 }}>
        <Txt v="strong">Kendiliğinden yenilenmez</Txt>
        <Txt c={color.muted}>Bir kez ödersin, süre dolunca biter. İptal etmen gereken bir şey yok. Fiyatlar uygulama yayına çıkarken belli olacak.</Txt>
      </View>
    </FormScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  pack: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 78, paddingHorizontal: 18 },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
}));
