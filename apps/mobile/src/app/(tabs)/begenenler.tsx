import { REVEAL, type LikeItem } from '@wimble/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Eye, Lock, Star } from '@/ui/icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLift } from '@/features/deckTone';
import { api } from '@/lib/api';
import { shortTime, timeUntil } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { useNow } from '@/lib/useNow';
import { useOnFocus } from '@/lib/useOnFocus';
import { Ambient } from '@/ui/Ambient';
import { Button } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Photo } from '@/ui/Photo';
import { Empty, TabHeader } from '@/ui/Screen';
import { Shelf } from '@/ui/Shelf';
import { color, gutter } from '@/ui/theme';
import { Fade, TopFade } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

/** Kilitliyken sunucudan gelen minik bulanık resim, açılınca altındaki fotoğraf ortaya çıkar. */
function Tile({ item, width, height, busy, onPress }: { item: LikeItem; width: number; height: number; busy: boolean; onPress: () => void }) {
  const [blurred] = useState(item.open ? null : item.preview);
  const big = width > 170;
  const what = item.kind === 'super' ? 'Süper beğendi' : 'Beğendi';
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ width, height, borderRadius: big ? 26 : 20, overflow: 'hidden', backgroundColor: color.raised, opacity: pressed ? 0.88 : 1 })}
      accessibilityLabel={item.open ? `${item.person.name}, ${item.person.age}. ${what}. Profili aç` : `Kilitli kişi. ${what}, ${shortTime(item.at)}. Açmak için dokun`}>
      {item.open && <Photo url={item.person.photos[0]?.url ?? null} name={item.person.name} style={StyleSheet.absoluteFill} />}
      {!item.open && (
        <Animated.View exiting={FadeOut.duration(900)} style={StyleSheet.absoluteFill}>
          {blurred && <Image source={{ uri: blurred }} blurRadius={14} contentFit="cover" style={styles.blurred} accessibilityElementsHidden />}
          <View style={[StyleSheet.absoluteFill, styles.center]}>{busy ? <ActivityIndicator color="#fff" /> : <Lock size={big ? 34 : 24} color="#fff" strokeWidth={2.2} />}</View>
        </Animated.View>
      )}
      <Fade height={big ? 96 : 66} color="#0b0f1a" />
      <View style={[styles.text, big && { left: 16, bottom: 15 }]}>
        {item.open && <Txt v={big ? 'heading' : 'label'} c="#fff" numberOfLines={1}>{item.person.name}, {item.person.age}</Txt>}
        <View style={styles.line}>
          {big && item.kind === 'super' && <Star size={14} color="#fff" fill="#fff" />}
          <Txt v="small" c="#fff" numberOfLines={1} style={!big && { fontSize: 13, lineHeight: 17 }}>{big ? `${what}, ` : ''}{shortTime(item.at)}</Txt>
        </View>
      </View>
    </Pressable>
  );
}

export default function LikesScreen() {
  const lift = useLift();
  const { top } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { likes, likesError, refreshLikes, setLikes } = useInbox();
  const { sheet } = useOverlay();
  const attempt = useAttempt();
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();
  useOnFocus(useCallback(() => void refreshLikes(), [refreshLikes]));

  const { left = 0, nextAt = null } = likes?.reveals ?? {};
  // Yeni hak geldiği anda sayı kendiliğinden artar.
  const due = !!nextAt && Date.parse(nextAt) <= now;
  // Telefonun saati sunucununkinden ileriyse ilk soruşta hak gelmemiş olabilir; gelene kadar yeniden sorulur.
  useEffect(() => { if (due) void refreshLikes(); }, [due, now, refreshLikes]);

  const locked = likes?.items.filter((i) => !i.open).length ?? 0;
  const supers = likes?.items.filter((i) => i.kind === 'super') ?? [];
  const others = likes?.items.filter((i) => i.kind === 'like') ?? [];
  // İki raf ekrana birlikte sığsın diye boyları pencereden hesaplanır.
  const tall = Math.max(210, Math.min(330, (window.height - top - lift - 280) * 0.66));
  const low = Math.max(140, Math.min(190, tall * 0.56));

  const reveal = async (item: LikeItem) => {
    setBusy(item.id);
    const result = await attempt(() => api.reveal(item.id));
    if (result) {
      haptic.press();
      setLikes((l) => l && { ...l, reveals: result.reveals, items: l.items.map((i) => (i.id === item.id ? result.item : i)) });
    } else await refreshLikes();
    setBusy(null);
  };
  const press = (item: LikeItem) => {
    if (item.open) return router.push(`/kisi/${item.person.id}?yanit=1`);
    if (busy) return;
    const plus = { label: 'Wimble Plus ile hepsini gör', icon: Eye, onPress: () => router.push('/plus') };
    if (left > 0) {
      return sheet({
        title: 'Bu kişi açılsın mı?', text: `${left > 1 ? `${left} hakkından birini` : 'Tek hakkını'} kullanırsın. Açtığın kişi hep açık kalır.`,
        actions: [{ label: 'Kim olduğunu gör', icon: Eye, onPress: () => reveal(item) }],
      });
    }
    sheet({ title: 'Şu an hakkın yok', text: nextAt ? `Sıradaki hakkın ${timeUntil(nextAt, now)} sonra gelir.` : undefined, actions: [plus] });
  };

  const tile = (item: LikeItem, height: number) => <Tile key={item.id} item={item} width={Math.round(height * 0.75)} height={height} busy={busy === item.id} onPress={() => press(item)} />;
  // Beğeni çoğalınca küçük raf iki sıra olur.
  const pairs = others.length > 6 ? others.filter((_, i) => i % 2 === 0).map((item, i) => [item, others[i * 2 + 1]] as const) : null;

  const header = (
    <View style={{ paddingBottom: 18 }}>
      <TabHeader title="Beğenenler" />
      {!!likes?.items.length && (
        <View style={styles.rights}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="label">{likes.plus ? 'Herkes açık' : locked === 0 ? 'Hepsini açtın' : left ? `${left} kişiyi açabilirsin` : `Sıradaki hak ${nextAt ? timeUntil(nextAt, now) : ''} sonra`}</Txt>
            <Txt v="small" c={color.muted}>{likes.plus ? 'Wimble Plus kullanıyorsun.' : `Her ${REVEAL.everyHours} saatte bir hak gelir, en fazla ${REVEAL.max} birikir.`}</Txt>
          </View>
          {!likes.plus && locked > 0 && <Button compact kind="quiet" title="Hepsini gör" onPress={() => router.push('/plus')} />}
        </View>
      )}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <Ambient />
      {!likes?.items.length && header}
      {!likes && !likesError && <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
      {!likes && likesError && <Empty title="Beğenenler açılamadı" text={likesError} action={<Button title="Yeniden dene" onPress={refreshLikes} />} />}
      {likes?.items.length === 0 && <Empty title="Şimdilik yeni beğeni yok" text="Biri seni beğenince burada görünür." action={<Button title="Keşfet’e dön" onPress={() => router.navigate('/')} />} />}
      {!!likes?.items.length && (
        <>
          <ScrollView contentContainerStyle={{ paddingBottom: 24 + lift }}
            refreshControl={<RefreshControl refreshing={refreshing} tintColor={color.accent} onRefresh={async () => { setRefreshing(true); await refreshLikes(); setRefreshing(false); }} />}>
            {header}
            {supers.length > 0 && (
              <>
                <View style={styles.title}><Star size={20} color={color.ink} fill={color.ink} /><Txt v="heading">Süper beğenenler</Txt></View>
                <Shelf gap={12}>{supers.map((i) => tile(i, tall))}</Shelf>
              </>
            )}
            {others.length > 0 && (
              <>
                {supers.length > 0 && <View style={[styles.title, { paddingTop: 22 }]}><Txt v="heading">Beğenenler</Txt></View>}
                <Shelf gap={10}>
                  {pairs ? pairs.map(([a, b]) => <View key={a.id} style={{ gap: 10 }}>{tile(a, low)}{b && tile(b, low)}</View>) : others.map((i) => tile(i, supers.length ? low : tall))}
                </Shelf>
              </>
            )}
          </ScrollView>
          <TopFade height={top + 14} color={color.ground} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rights: { paddingHorizontal: gutter, flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: gutter, paddingBottom: 12 },
  center: { alignItems: 'center', justifyContent: 'center' },
  // Bulanıklığın kenarı içeri sızmasın diye resim karodan taşar.
  blurred: { position: 'absolute', left: -24, right: -24, top: -24, bottom: -24 },
  text: { position: 'absolute', left: 12, right: 10, bottom: 11, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
