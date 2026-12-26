import { CROWDS, LIMITS, ROOM_RULES, ROOM_TOPICS, type RoomTopic } from '@wimble/shared';
import { router } from 'expo-router';
import { DoorOpen, KeyRound } from '@/ui/icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PlacePicker } from '@/features/PlacePicker';
import { MiniTable } from '@/features/Table';
import { api, type NewRoom } from '@/lib/api';
import { useRoom } from '@/lib/room';
import { useMe } from '@/lib/session';
import { useGlass } from '@/lib/appearance';
import { Glass } from '@/ui/Glass';
import { Button, tinted } from '@/ui/Button';
import { Chips, Field, Section, Stepper } from '@/ui/forms';
import { haptic } from '@/ui/haptics';
import { useAttempt } from '@/ui/Overlay';
import { FormScreen } from '@/ui/Screen';
import { color, radius, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const IDEAS: Record<RoomTopic, string> = {
  sohbet: 'Bugün başına ne geldi?', muzik: 'Herkes bir şarkı getirsin', film: 'Yarıda bıraktığın film?', iliski: 'İlk buluşmada asla yapmam',
  gece: 'Uyku tutmayanlar masası', oyun: 'Tavlada zar mı, ustalık mı?', yemek: 'En iyi lahmacun nerede?', gezi: 'Tek başına gidilecek yerler',
};
const ENTRIES = [
  { id: 'open', icon: DoorOpen, title: 'Kapı açık', text: 'Boş sandalye varsa herkes oturur.' },
  { id: 'approval', icon: KeyRound, title: 'Ben onaylarım', text: 'Profile bakıp kabul edersin.' },
] as const;

export default function NewRoomScreen() {
  const me = useMe();
  const attempt = useAttempt();
  const { enter } = useRoom();
  const [busy, setBusy] = useState(false);
  const cam = useGlass();
  const [form, setForm] = useState<NewRoom>({ title: '', topic: 'sohbet', district: me.district, entry: 'open', capacity: ROOM_RULES.maxCapacity, crowd: 'all' });
  const crowds = CROWDS.filter((c) => c.id !== 'women' || me.gender === 'woman');
  // Kadın odası selfie onayı ister; onay beklerken oda açılamaz.
  const unverified = form.crowd === 'women' && !me.verified;
  const set = (patch: Partial<NewRoom>) => setForm((f) => ({ ...f, ...patch }));
  const mySeat = { userId: me.id, name: me.name, age: 0, photo: me.photos[0]?.url ?? null, isOwner: true, muted: false };

  const create = async () => {
    setBusy(true);
    const room = await attempt(() => api.createRoom({ ...form, title: form.title.trim() }));
    if (room && (await enter(room.id)) === 'in') router.replace(`/oda/${room.id}`);
    setBusy(false);
  };
  return (
    <FormScreen close title="Bir masa kur" note={`Oda ${ROOM_RULES.lifetimeHours} saat açık kalır, istediğin an kapatırsın.`}
      footer={<Button title="Odayı aç" kind="live" onPress={create} busy={busy} disabled={form.title.trim().length < 3 || unverified} />}>
      <Section title="Ne konuşacaksınız?">
        <Chips options={ROOM_TOPICS} value={[form.topic]} max={1} onChange={([topic]) => topic && set({ topic })} />
        <Field label="Odanın adı" value={form.title} onChangeText={(title) => set({ title })} maxLength={LIMITS.roomTitle} counter placeholder={IDEAS[form.topic]} />
      </Section>
      <Section title="Kaç sandalye?">
        <View style={{ alignItems: 'center', gap: 14 }}>
          <MiniTable seats={[mySeat]} capacity={form.capacity} size={170} />
          <View style={{ alignSelf: 'stretch' }}><Stepper label="Sen dahil" value={form.capacity} min={ROOM_RULES.minCapacity} max={ROOM_RULES.maxCapacity} format={(n) => `${n} kişi`} onChange={(capacity) => set({ capacity })} /></View>
        </View>
      </Section>
      <Section title="Kim girebilir?">
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {ENTRIES.map(({ id, icon: Icon, title, text }) => {
            const on = form.entry === id;
            return (
              <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { haptic.select(); set({ entry: id }); }} style={[styles.entry, on && { borderColor: color.accent, backgroundColor: color.raised }, cam && { backgroundColor: 'transparent', borderColor: 'transparent' }]}>
                {cam && <Glass radius={radius.m} tint={on ? tinted(color) : undefined} />}
                <Icon size={26} color={on ? color.accent : color.muted} strokeWidth={2.3} />
                <Txt v="label">{title}</Txt>
                <Txt v="small" c={color.muted}>{text}</Txt>
              </Pressable>
            );
          })}
        </View>
      </Section>
      <Section title="Kimler otursun?" note={CROWDS.find((c) => c.id === form.crowd)!.text}>
        <Chips options={crowds} value={[form.crowd]} max={1} onChange={([crowd]) => crowd && set({ crowd })} />
        {unverified && (me.selfie === 'waiting'
          ? <Txt v="small" c={color.muted}>Selfie’n inceleniyor. Onaylanınca bu odayı açabilirsin.</Txt>
          : <Button compact kind="quiet" title="Selfie gönder" onPress={() => router.push('/selfie')} />)}
      </Section>
      <Section title="Nerede?" note="Yakındakiler odanı önce görür.">
        <PlacePicker value={form.district} onChange={(district) => set({ district })} />
      </Section>
    </FormScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  entry: { flex: 1, gap: 6, padding: 16, borderRadius: radius.m, borderWidth: 2, borderColor: color.line, backgroundColor: color.card },
}));
