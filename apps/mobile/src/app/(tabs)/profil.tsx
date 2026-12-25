import { ageFrom, DISTRICTS, labelOf } from '@wimble/shared';
import { router } from 'expo-router';
import { ChevronRight, Eye, LogOut, Pencil, ScanFace, SlidersHorizontal, Trash2, type LucideIcon } from '@/ui/icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { isDemo } from '@/lib/api';
import { THEMES, useAppearance } from '@/lib/appearance';
import { useMe, useSession } from '@/lib/session';
import { passkeySupported, setUpPasskey } from '@/lib/signIn';
import { useLift } from '@/features/deckTone';
import { Ambient } from '@/ui/Ambient';
import { Button } from '@/ui/Button';
import { Chips } from '@/ui/forms';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Photo } from '@/ui/Photo';
import { TabHeader } from '@/ui/Screen';
import { alpha, color, gutter, radius, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

function Row({ icon: Icon, label, onPress, danger }: { icon: LucideIcon; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: color.raised }]}>
      <Icon size={21} color={danger ? color.danger : color.ink} strokeWidth={2.2} />
      <Txt v="strong" c={danger ? color.danger : color.ink} style={{ flex: 1 }}>{label}</Txt>
      {!danger && <ChevronRight size={20} color={color.muted} />}
    </Pressable>
  );
}

export default function Profile() {
  const me = useMe();
  const { signOut, deleteAccount } = useSession();
  const { sheet, toast } = useOverlay();
  const attempt = useAttempt();
  const lift = useLift();
  const { theme, setTheme, glass, setGlass } = useAppearance();
  return (
    <View style={{ flex: 1 }}>
      <Ambient />
      <TabHeader title="Profil" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 28 + lift, gap: 22 }}>
        <View style={[styles.card, glass && styles.sheer]}>
          <Photo url={me.photos[0]?.url ?? null} name={me.name} style={styles.photo} />
          <View style={{ flex: 1, justifyContent: 'space-between', gap: 12 }}>
            <View style={{ gap: 2 }}>
              <Txt v="title">{me.name}, {ageFrom(me.birthdate!)}</Txt>
              <Txt v="small" c={color.muted}>{labelOf(DISTRICTS, me.district)}</Txt>
            </View>
            <Button compact title="Düzenle" icon={Pencil} onPress={() => router.push('/duzenle')} />
          </View>
        </View>
        <View style={[styles.card, glass && styles.sheer, { flexDirection: 'column', gap: 12, padding: 18 }]}>
          <Txt v="strong">Görünüm</Txt>
          <Chips options={THEMES} value={[theme]} max={1} onChange={([next]) => next && setTheme(next)} />
          <Txt v="strong">Düğmeler</Txt>
          <Chips options={[{ id: 'duz', label: 'Düz' }, { id: 'cam', label: 'Cam (deneme)' }]} value={[glass ? 'cam' : 'duz']} max={1} onChange={([next]) => setGlass(next === 'cam')} />
        </View>
        <View style={[styles.list, glass && styles.sheer]}>
          <Row icon={Eye} label="Başkaları seni nasıl görüyor?" onPress={() => router.push(`/kisi/${me.id}`)} />
          <Row icon={SlidersHorizontal} label="Kimi göreceğin" onPress={() => router.push('/suzgec')} />
          {!isDemo && passkeySupported() && (
            <Row icon={ScanFace} label="Hızlı girişi kur" onPress={() => attempt(async () => { if (await setUpPasskey()) toast('Hazır. Artık yüzünle, parmak izinle ya da ekran kilidinle girebilirsin.'); })} />
          )}
          <Row icon={LogOut} label="Çıkış yap" onPress={() => sheet({ title: 'Çıkış yapılsın mı?', text: 'Profilin ve eşleşmelerin durur. Bir masadaysan kalkarsın.', actions: [{ label: 'Çıkış yap', onPress: signOut }] })} />
          <Row icon={Trash2} label="Hesabı sil" danger onPress={() => sheet({
            title: 'Hesabın silinsin mi?', text: 'Fotoğrafların, eşleşmelerin ve mesajların hemen silinir. Bu işlem geri alınamaz.',
            actions: [{ label: 'Hesabımı kalıcı olarak sil', danger: true, onPress: () => attempt(deleteAccount) }],
          })} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  card: { flexDirection: 'row', gap: 18, backgroundColor: color.card, borderRadius: radius.l, padding: 14 },
  photo: { width: 124, height: 162, borderRadius: radius.m },
  sheer: { backgroundColor: alpha(color.card, 0.5), boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22)' },
  list: { backgroundColor: color.card, borderRadius: radius.l, overflow: 'hidden' },
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18 },
}));
