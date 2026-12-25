import type { Candidate, SwipeKind, Widen } from '@wimble/shared';
import { ANYWHERE } from '@wimble/shared';
import { router, useIsFocused } from 'expo-router';
import { RotateCcw, SlidersHorizontal, Star, X } from '@/ui/icons';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import Animated, { Easing, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeckTone, useLift } from '@/features/deckTone';
import { toInput } from '@/features/profileForm';
import { ProfileView } from '@/features/ProfileView';
import { Flow, Pull, SwipeCard, type SwipeHandle } from '@/features/SwipeCard';
import { useSafety } from '@/features/useSafety';
import { api, errorText } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { useOnFocus } from '@/lib/useOnFocus';
import { useResource } from '@/lib/useResource';
import { Ambient } from '@/ui/Ambient';
import { Button, glass, IconButton, RoundButton } from '@/ui/Button';
import { useOverlay } from '@/ui/Overlay';
import { Empty, TabHeader } from '@/ui/Screen';
import { StatusBar } from '@/ui/StatusBar';
import { color, gutter, toneOf } from '@/ui/theme';
import { ToneProvider, useToneFill } from '@/ui/tone';

/** Kart uzaklaşınca kenarlarda görünen zemin. */
const Ground = () => <Animated.View style={[StyleSheet.absoluteFill, useToneFill((t) => t.ground)]} />;

export default function Discover() {
  const me = useMe();
  const { setMe } = useSession();
  const { toast, sheet } = useOverlay();
  const safety = useSafety();
  const { top } = useSafeAreaInsets();
  const lift = useLift();
  const focused = useIsFocused();
  const [deck, setDeck] = useState<Candidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [open, setOpen] = useState<Candidate | null>(null);
  const card = useRef<SwipeHandle>(null);
  const drag = useSharedValue(0);
  const finger = useSharedValue(0);
  const drain = useSharedValue(0);
  const owner = useSharedValue('');
  const motion = { owner, drag, finger, drain };
  const [settled, setSettled] = useState<string>();
  const [height, setHeight] = useState(0);
  // Kaydırmalar sırayla gönderilir; yeni liste ancak hepsi bitince istenir.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const flinging = useRef(false);

  const load = useCallback(async () => {
    await queue.current;
    try {
      setDeck(await api.discover());
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useOnFocus(load);

  const first = deck?.[0];
  const empty = deck?.length === 0;
  const [widen, setWiden] = useState<Widen | null>(null);
  useEffect(() => { if (empty) api.widen().then(setWiden, () => setWiden(null)); }, [empty, me.filters]);
  const applyWiden = async (next: Widen) => {
    try {
      setMe(await api.saveProfile({ ...toInput(me), filters: next.filters }));
      await load();
    } catch (e) {
      toast(errorText(e));
    }
  };
  // Yeni kişi üste gelince ekranı kaplayan renk öbür yandan akıp gider.
  useEffect(() => {
    flinging.current = false;
    if (drag.get() !== 0) {
      drain.set(0.001);
      drain.set(withTiming(1, { duration: 560, easing: Easing.inOut(Easing.cubic) }, (finished) => {
        if (finished) { drag.set(0); drain.set(0); finger.set(0); }
        scheduleOnRN(setSettled, first?.id);
      }));
    } else {
      drag.set(0);
      setSettled(first?.id);
    }
  }, [first?.id]);

  const onSwiped = (person: Candidate, kind: SwipeKind) => {
    const remaining = (deck ?? []).filter((p) => p.id !== person.id);
    setDeck(remaining);
    queue.current = queue.current.then(async () => {
      try {
        const { match, superLikesLeft } = await api.swipe(person.id, kind);
        if (kind === 'super') setMe({ ...me, superLikesLeft });
        setCanUndo(!match);
      } catch (e) {
        toast(errorText(e));
        if ((e as { status?: number }).status !== 404) setDeck((d) => [person, ...(d ?? []).filter((p) => p.id !== person.id)]);
      }
    });
    if (remaining.length <= 1) void load();
  };
  const act = (kind: SwipeKind) => {
    if (!first || flinging.current) return;
    if (kind === 'super' && me.superLikesLeft === 0) return toast('Bugünkü süper beğenilerin bitti. Yarın yenilenir.');
    flinging.current = true;
    card.current?.fling(kind);
  };
  const undo = async () => {
    setCanUndo(false);
    await queue.current;
    try {
      const { person, superLikesLeft } = await api.undoSwipe();
      setMe({ ...me, superLikesLeft });
      if (person) setDeck((d) => [person, ...(d ?? []).filter((p) => p.id !== person.id)]);
    } catch (e) {
      toast(errorText(e));
    }
  };

  const rooms = useResource(api.rooms, ['room']).data;
  const roomOf = (id: string) => rooms?.find((r) => !r.pair && r.seats.some((s) => s.userId === id))?.title;
  const tone = first ? toneOf(first.photos[0]?.url) : color;
  const nextTone = deck?.[1] ? toneOf(deck[1].photos[0]?.url) : tone;
  const blend = first && { id: first.id, to: nextTone, owner, drag };
  const setDeckTone = useContext(DeckTone);
  // Menü kartla aynı karede değişsin diye boyamadan önce bildirilir.
  useLayoutEffect(() => setDeckTone(first ? { tone, blend: { id: first.id, to: nextTone, owner, drag } } : null), [first?.id, tone, nextTone, setDeckTone, owner, drag]);
  const toFilters = () => router.push('/suzgec');
  const likeButton = (after?: () => void) => <Button title="Beğen" heart height={54} style={{ flex: 1 }} onPress={() => { after?.(); act('like'); }} />;

  return (
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {!first && <Ambient />}
      {!first && <TabHeader title="Keşfet" right={<IconButton icon={SlidersHorizontal} label="Kimi göreceğini ayarla" onPress={toFilters} />} />}
      {!deck && !error && <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
      {error && !first && <Empty title="Liste açılamadı" text={error} action={<Button title="Yeniden dene" onPress={load} />} />}
      {deck && !first && !error && (
        <Empty title="Şimdilik herkesi gördün" text={widen ? `${widen.what === 'age' ? 'Yaş aralığını biraz açarsan' : widen.filters.maxKm >= ANYWHERE ? 'Uzaklığı sınırsız yaparsan' : `Uzaklığı ${widen.filters.maxKm} km yaparsan`} ${widen.people} kişi daha var.` : 'Aralığı genişlet ya da bir masaya otur. Odalarda filtre yok, sohbet var.'}
          action={<View style={{ gap: 12 }}>{widen && <Button title={widen.what === 'age' ? `${widen.filters.minAge}–${widen.filters.maxAge} yaş yap` : widen.filters.maxKm >= ANYWHERE ? 'Sınırsız yap' : `${widen.filters.maxKm} km yap`} onPress={() => void applyWiden(widen)} />}<Button title="Açık odalara bak" kind={widen ? 'quiet' : undefined} onPress={() => router.navigate('/odalar')} />{!widen && <Button title="Aralığı genişlet" kind="quiet" onPress={toFilters} />}</View>} />
      )}
      {first && (
        <ToneProvider tone={tone} blend={blend}>
          {focused && <StatusBar style="light" />}
          <Ground />
          {deck.slice(0, 2).reverse().map((p) => (
            <SwipeCard key={p.id} ref={p === first ? card : null} top={p === first} person={p} room={roomOf(p.id)} motion={motion} height={height} lift={lift}
              onSwiped={onSwiped} onOpen={() => setOpen(first)} onRoom={() => router.navigate('/odalar')} />
          ))}
          <Flow motion={motion} height={height} tone={settled === first.id ? nextTone : tone} />
          <View style={[styles.top, { top: top + 22 }]}>
            {canUndo && <IconButton icon={RotateCcw} label="Son kaydırmayı geri al" tint="#fff" ground={glass} onPress={undo} />}
            <IconButton icon={SlidersHorizontal} label="Kimi göreceğini ayarla" tint="#fff" ground={glass} onPress={toFilters} />
          </View>
          <View style={[styles.actions, { bottom: lift + 6 }]}>
            <Pull motion={motion} side={-1}><RoundButton icon={X} label="Geç" size={54} onPress={() => act('pass')} /></Pull>
            <Pull motion={motion} side={1} style={{ flex: 1 }}><Button title="Beğen" heart height={54} onPress={() => act('like')} /></Pull>
            <RoundButton icon={Star} label={`Süper beğen, ${me.superLikesLeft} hakkın var`} size={54} filled onPress={() => act('super')} />
          </View>
        </ToneProvider>
      )}
      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)} transparent>
        {open && (
          <View style={styles.modal}>
            <ProfileView person={open} km={open.distanceKm} onClose={() => setOpen(null)}
              onMore={() => {
                const person = open;
                setOpen(null);
                sheet({ title: person.name, actions: safety(person, () => setDeck((d) => (d ?? []).filter((p) => p.id !== person.id))) });
              }}
              actions={<><RoundButton icon={X} label="Geç" size={54} onPress={() => { setOpen(null); act('pass'); }} />{likeButton(() => setOpen(null))}</>} />
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', right: 16, flexDirection: 'row', gap: 8 },
  actions: { position: 'absolute', left: gutter, right: gutter, flexDirection: 'row', gap: 10 },
  modal: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
});
