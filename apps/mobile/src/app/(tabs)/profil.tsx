import { ageFrom, ANYWHERE, DISTRICTS, GENDERS, labelOf, LIMITS } from '@wimble/shared';
import { router, useIsFocused } from 'expo-router';
import { BadgeCheck, ChevronRight, Eye, FastForward, Heart, ImageUp, LogOut, RotateCcw, Pencil, ScanFace, SlidersHorizontal, Star, Trash2, UserX, type LucideIcon } from '@/ui/icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { completeness } from '@/features/completeness';
import { photoNote } from '@/features/photoNote';
import { useLift } from '@/features/deckTone';
import { Progress } from '@/features/Progress';
import { api, isDemo } from '@/lib/api';
import { longDate } from '@/lib/format';
import { THEMES, useAppearance, type Theme } from '@/lib/appearance';
import { useMe, useSession } from '@/lib/session';
import { passkeySupported, setUpPasskey } from '@/lib/signIn';
import { Ambient } from '@/ui/Ambient';
import { Button } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Panel } from '@/ui/Panel';
import { Photo } from '@/ui/Photo';
import { StatusBar } from '@/ui/StatusBar';
import { alpha, color, font, gutter, themed } from '@/ui/theme';
import { Fade, TopFade, TopShade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

function Row({ icon: Icon, label, value, onPress, danger, last }: { icon: LucideIcon; label: string; value?: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  const tint = danger ? color.danger : color.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: alpha(color.raised, 0.6) }]}>
      <View style={[styles.badge, { backgroundColor: alpha(danger ? color.danger : color.accent, 0.16) }]}><Icon size={19} color={danger ? color.danger : color.accent} strokeWidth={2.3} /></View>
      <View style={[styles.rowText, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.line }]}>
        <View style={{ flex: 1 }}>
          <Txt v="strong" c={tint}>{label}</Txt>
          {value && <Txt v="small" c={color.muted} numberOfLines={1}>{value}</Txt>}
        </View>
        {!danger && <ChevronRight size={19} color={color.muted} />}
      </View>
    </Pressable>
  );
}

const faces = { light: { back: '#e9edf6', card: '#ffffff', bar: '#44639f', text: '#1a2130' }, dark: { back: '#101728', card: '#26314a', bar: '#c4d3f7', text: '#f4f6fb' } };

/** Temanın küçük bir ekran resmi. "Otomatik" ikisini yarı yarıya gösterir. */
function ThemeCard({ id, label, on, onPress }: { id: Theme; label: string; on: boolean; onPress: () => void }) {
  const halves = id === 'auto' ? (['light', 'dark'] as const) : [id];
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => { haptic.select(); onPress(); }} style={({ pressed }) => ({ flex: 1, gap: 8, alignItems: 'center', transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <View style={[styles.mini, { borderColor: on ? color.accent : 'transparent' }]}>
        <View style={styles.miniScreen}>
          {halves.map((h) => (
            <View key={h} style={{ flex: 1, backgroundColor: faces[h].back, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', left: h === 'dark' && id === 'auto' ? '-100%' : 0, width: id === 'auto' ? '200%' : '100%', height: '100%', padding: 8, gap: 5 }}>
                <View style={{ width: '46%', height: 6, borderRadius: 3, backgroundColor: faces[h].text }} />
                <View style={{ flex: 1, borderRadius: 7, backgroundColor: faces[h].card }} />
                <View style={{ height: 11, borderRadius: 6, backgroundColor: faces[h].bar }} />
              </View>
            </View>
          ))}
        </View>
      </View>
      <Txt v="small" c={on ? color.ink : color.muted}>{label}</Txt>
    </Pressable>
  );
}

function Toggle({ label, note, on, onChange }: { label: string; note: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => { haptic.select(); onChange(!on); }} style={styles.toggle}>
      <View style={{ flex: 1 }}><Txt v="strong">{label}</Txt><Txt v="small" c={color.muted}>{note}</Txt></View>
      <View style={[styles.track, { backgroundColor: on ? color.accent : color.line }]}><View style={[styles.knob, { backgroundColor: on ? color.onAccent : color.card, marginLeft: on ? 22 : 0 }]} /></View>
    </Pressable>
  );
}

export default function Profile() {
  const focused = useIsFocused();
  const me = useMe();
  const { signOut, deleteAccount } = useSession();
  const { sheet, toast } = useOverlay();
  const attempt = useAttempt();
  const lift = useLift();
  const { top } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { theme, setTheme, scheme, glass, setGlass } = useAppearance();
  const height = Math.round(Math.min(Math.min(window.width, 480) * 1.02, window.height * 0.5));
  const [past, setPast] = useState(false);
  const { percent, next } = completeness(me);
  const note = photoNote(me);
  const { interestedIn, minAge, maxAge, maxKm } = me.filters;
  const who = interestedIn.length === GENDERS.length ? 'Herkes' : GENDERS.filter((g) => interestedIn.includes(g.id)).map((g) => g.plural).join(', ');
  return (
    <View style={{ flex: 1 }}>
      {focused && <StatusBar style={past && scheme === 'light' ? 'dark' : 'light'} />}
      <Ambient />
      <ScrollView scrollEventThrottle={32} onScroll={(e) => setPast(e.nativeEvent.contentOffset.y > height - top - 40)} contentContainerStyle={{ paddingBottom: 28 + lift }}>
        <View style={{ height }}>
          <Photo url={me.photos[0]?.url ?? null} name={me.name} style={{ height }} />
          <TopShade height={top + 64} />
          <Fade height={Math.round(height * 0.55)} color={color.ground} />
          <View style={styles.title}>
            <Txt v="hero" numberOfLines={1} adjustsFontSizeToFit style={styles.name}>{me.name} <Txt v="hero" style={[styles.name, { fontFamily: font.body }]}>{ageFrom(me.birthdate!)}</Txt></Txt>
            <Txt v="strong" c={color.muted}>{labelOf(DISTRICTS, me.district)}</Txt>
          </View>
        </View>
        {/* Kapağın bittiği yerde arkadaki renkler birden başlamasın. */}
        <View style={{ position: 'absolute', top: height - 1, left: 0, right: 0 }} pointerEvents="none"><TopFade height={220} color={color.ground} /></View>
        <View style={styles.content}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Düzenle" icon={Pencil} height={52} style={{ flex: 1 }} onPress={() => router.push('/duzenle')} />
            <Button title="Önizle" kind="quiet" icon={Eye} height={52} style={{ flex: 1 }} onPress={() => router.push(`/kisi/${me.id}`)} />
          </View>
          {note && (
            <Pressable accessibilityRole="button" onPress={() => router.push('/duzenle')} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Panel style={{ gap: 2 }}><Txt v="heading">{note.title}</Txt><Txt v="small" c={color.muted}>{note.text}</Txt></Panel>
            </Pressable>
          )}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Profilin yüzde ${percent} dolu. ${next ?? ''}`} onPress={() => router.push('/duzenle')} style={({ pressed }) => ({ flex: 1.25, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Panel style={styles.tile}>
                <Progress percent={percent} />
                <View style={{ gap: 2 }}><Txt v="strong">{next ? 'Profilini tamamla' : 'Profilin tamam'}</Txt><Txt v="small" c={color.muted}>{next ?? 'Eline sağlık, her şey dolu.'}</Txt></View>
              </Panel>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Panel style={styles.tile}>
                <View style={{ height: 64, flexDirection: 'row', alignItems: 'center', gap: 4 }} accessible accessibilityLabel={`${me.superLikesLeft} süper beğeni hakkın var`}>
                  {Array.from({ length: LIMITS.superLikesPerDay }, (_, i) => <Star key={i} size={28} color={color.accent} fill={i < me.superLikesLeft ? color.accent : 'none'} strokeWidth={2} />)}
                </View>
                <View style={{ gap: 2 }}><Txt v="strong">Süper beğeni</Txt><Txt v="small" c={color.muted}>{me.superLikesLeft ? `Bugün ${me.superLikesLeft} hakkın var` : 'Yarın yenilenir'}</Txt></View>
              </Panel>
            </View>
          </View>
          <Panel style={{ gap: 2 }}>
            <Txt v="heading">{me.shownThisWeek ? `Bu hafta ${me.shownThisWeek} kişiye gösterildin` : 'Bu hafta henüz gösterilmedin'}</Txt>
            <Txt v="small" c={color.muted}>Son 7 günde profilini Keşfet’te gören kişi sayısı.</Txt>
          </Panel>
          <Panel>
            <Txt v="heading">Görünüm</Txt>
            <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">{THEMES.map((t) => <ThemeCard key={t.id} {...t} on={theme === t.id} onPress={() => setTheme(t.id)} />)}</View>
            <Toggle label="Cam düğmeler" note="Deneme görünümü" on={glass} onChange={setGlass} />
          </Panel>
          <Panel style={styles.list}>
            <Row icon={SlidersHorizontal} label="Kimi göreceğin" value={`${who}, ${minAge}–${maxAge} yaş, ${maxKm >= ANYWHERE ? 'her yer' : `${maxKm} km`}`} onPress={() => router.push('/suzgec')} />
            <Row icon={Heart} label="Wimble Plus" value={me.plusUntil ? `${longDate(me.plusUntil)} gününe kadar açık` : 'Seni beğenen herkesi gör'} onPress={() => router.push('/plus')} />
            <Row icon={BadgeCheck} label="Selfie doğrulama" value={me.verified ? 'Profilin onaylı' : me.selfie === 'waiting' ? 'İnceleniyor' : 'Profilindeki kişi olduğunu göster'} onPress={() => router.push('/selfie')} />
            <Row icon={ImageUp} label="Bu benim fotoğrafım" value="Biri fotoğrafını kullanıyorsa bildir" onPress={() => router.push('/fotografim')} />
            {!isDemo && passkeySupported() && (
              <Row icon={ScanFace} label="Hızlı girişi kur" onPress={() => attempt(async () => { if (await setUpPasskey()) toast('Hazır. Artık yüzünle, parmak izinle ya da ekran kilidinle girebilirsin.'); })} />
            )}
            <Row icon={LogOut} label="Çıkış yap" onPress={() => sheet({ title: 'Çıkış yapılsın mı?', text: 'Profilin ve eşleşmelerin durur. Bir masadaysan kalkarsın.', actions: [{ label: 'Çıkış yap', onPress: signOut }] })} />
            <Row icon={Trash2} label="Hesabı sil" danger last onPress={() => sheet({
              title: 'Hesabın silinsin mi?', text: 'Fotoğrafların, eşleşmelerin ve mesajların hemen silinir. Bu işlem geri alınamaz.',
              actions: [{ label: 'Hesabımı kalıcı olarak sil', danger: true, onPress: () => attempt(deleteAccount) }],
            })} />
          </Panel>
          {isDemo && (
            <Panel style={styles.list}>
              <Txt v="heading" style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>Yalnızca denemede</Txt>
              <Row icon={FastForward} label="6 saat ileri al" value="Beğenenler’de yeni hak gelir" onPress={() => attempt(async () => { await api.demo('saat'); toast('6 saat geçmiş sayıldı.'); })} />
              <Row icon={RotateCcw} label="Ücretsiz pakete dön" value="Wimble Plus’ı kapatır" onPress={() => attempt(async () => { await api.demo('normal'); toast('Ücretsiz paketteyiz.'); })} />
              <Row icon={ImageUp} label="Kaldırılan fotoğrafı gör" value="Son fotoğrafın uygun bulunmamış sayılır" onPress={() => attempt(() => api.demo('foto'))} />
              <Row icon={UserX} label="Kapatılan hesap ekranını gör" value="İtiraz edince birazdan geri açılır" last onPress={() => attempt(() => api.demo('kapat'))} />
            </Panel>
          )}
        </View>
      </ScrollView>
      {past && <TopFade height={top + 26} color={color.ground} />}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  title: { position: 'absolute', left: gutter, right: gutter, bottom: 14 },
  name: { fontSize: 50, lineHeight: 56, letterSpacing: -2 },
  content: { paddingHorizontal: gutter, gap: 14, marginTop: 4 },
  tile: { flex: 1, padding: 16, gap: 12 },
  mini: { alignSelf: 'stretch', borderRadius: 20, borderWidth: 2.5, padding: 3 },
  miniScreen: { height: 92, borderRadius: 14, overflow: 'hidden', flexDirection: 'row' },
  toggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 14 },
  track: { width: 52, height: 30, borderRadius: 15, padding: 3 },
  knob: { width: 24, height: 24, borderRadius: 12 },
  list: { padding: 0, paddingVertical: 6, gap: 0, overflow: 'hidden' },
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 13, paddingLeft: 16 },
  badge: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 16, paddingVertical: 9 },
}));
