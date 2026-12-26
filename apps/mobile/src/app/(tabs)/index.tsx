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
  const { setMe, refreshMe } = useSession();
  const { toast, sheet } = useOverlay();
  const safety = useSafety();
  const { top } = useSafeAreaInsets();
  const lift = useLift();
  const focused = useIsFocused();
  const [deck, show] = useState<Candidate[] | null>(null);
  // Animasyondan dönen işlevler eski listeyi tutar; güncel liste hep buradan okunur.
  const cards = useRef<Candidate[] | null>(null);
  const setDeck = useCallback((next: (now: Candidate[]) => Candidate[]) => {
    cards.current = next(cards.current ?? []);
    show(cards.current);
  }, []);
  const [error, setError] = useState<string | null>(null);
  /** Son kaydırılan kişi; eşleşme olduysa geri alınamaz. */
  const last = useRef<string | null>(null);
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
  /** Bu açılışta kaydırılanlar: istek yoldayken gelen liste onları geri getirmesin. */
  const swiped = useRef(new Set<string>());
  const turn = useRef(0);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    await queue.current;
    try {
      const fresh = await api.discover();
      if (mine !== turn.current) return;
      // Bakılan kart parmağın altından kaymasın diye üstte kalır.
      setDeck(([top]) => {
        const next = fresh.filter((p) => !swiped.current.has(p.id));
        const same = next.find((p) => p.id === top?.id);
        return same ? [same, ...next.filter((p) => p !== same)] : next;
      });
      setError(null);
    } catch (e) {
      if (mine === turn.current) setError(errorText(e));
    }
  }, [setDeck]);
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
    if (swiped.current.has(person.id)) return;
    swiped.current.add(person.id);
    setDeck((d) => d.filter((p) => p.id !== person.id));
    queue.current = queue.current.then(async () => {
      try {
        const { match, superLikesLeft } = await api.swipe(person.id, kind);
        if (kind === 'super') setMe((m) => ({ ...m, superLikesLeft }));
        last.current = match ? null : person.id;
        setCanUndo(!match);
      } catch (e) {
        toast(errorText(e));
        const status = (e as { status?: number }).status;
        if (status === 429) void refreshMe().catch(() => {});
        if (status !== 404) back(person);
      }
    });
    if (cards.current!.length <= 1) void load();
  };
  /** Kaydırılmadıysa ya da geri alındıysa kart yeniden en üste gelir. */
  const back = (person: Candidate) => {
    swiped.current.delete(person.id);
    setDeck((d) => [person, ...d.filter((p) => p.id !== person.id)]);
  };
  /** `who`: profili açık olan kişi. Arkada liste değiştiyse karar başkasına gitmesin. */
  const act = async (kind: SwipeKind, who = first) => {
    if (!who || flinging.current) return;
    if (kind === 'super' && me.superLikesLeft === 0) {
      // Gün dönmüş olabilir; sunucuya sormadan geri çevrilmez.
      const left = await refreshMe().then((m) => m.superLikesLeft, () => 0);
      if (left === 0) return toast('Bugünkü süper beğenilerin bitti. Yarın yenilenir.');
    }
    if (flinging.current || cards.current?.[0]?.id !== who.id) return;
    flinging.current = true;
    card.current?.fling(kind);
  };
  const undo = async () => {
    setCanUndo(false);
    await queue.current;
    const id = last.current;
    last.current = null;
    setCanUndo(false);
    if (!id) return;
    try {
      const { person, superLikesLeft } = await api.undoSwipe(id);
      setMe((m) => ({ ...m, superLikesLeft }));
      if (person) back(person);
      else toast('Bu profile artık ulaşılamıyor.');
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
  const likeButton = (after?: () => void) => <Button title="Beğen" heart height={54} style={{ flex: 1 }} onPress={() => { after?.(); void act('like', open ?? first); }} />;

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
              onSwiped={onSwiped} onCancel={() => { flinging.current = false; }} onOpen={() => setOpen(first)} onRoom={() => router.navigate('/odalar')} />
          ))}
          <Flow motion={motion} height={height} tone={settled === first.id ? nextTone : tone} />
          <View style={[styles.top, { top: top + 22 }]}>
            {canUndo && <IconButton icon={RotateCcw} label="Son kaydırmayı geri al" tint="#fff" ground={glass} onPress={undo} />}
            <IconButton icon={SlidersHorizontal} label="Kimi göreceğini ayarla" tint="#fff" ground={glass} onPress={toFilters} />
          </View>
          <View style={[styles.actions, { bottom: lift + 6 }]}>
            <Pull motion={motion} side={-1}><RoundButton icon={X} label="Geç" size={54} onPress={() => void act('pass')} /></Pull>
            <Pull motion={motion} side={1} style={{ flex: 1 }}><Button title="Beğen" heart height={54} onPress={() => void act('like')} /></Pull>
            <RoundButton icon={Star} label={`Süper beğen, ${me.superLikesLeft} hakkın var`} size={54} filled onPress={() => void act('super')} />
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
                sheet({ title: person.name, actions: safety(person, () => setDeck((d) => d.filter((p) => p.id !== person.id))) });
              }}
              actions={<><RoundButton icon={X} label="Geç" size={54} onPress={() => { setOpen(null); void act('pass', open); }} />{likeButton(() => setOpen(null))}</>} />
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
