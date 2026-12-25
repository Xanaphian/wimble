import type { Candidate, SwipeKind } from '@wimble/shared';
import { router } from 'expo-router';
import { Heart, RotateCcw, SlidersHorizontal, Star, X } from '@/ui/icons';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeckTone } from '@/features/deckTone';
import { ProfileView } from '@/features/ProfileView';
import { NextCard, SwipeCard, type SwipeHandle } from '@/features/SwipeCard';
import { useSafety } from '@/features/useSafety';
import { api, errorText } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { useOnFocus } from '@/lib/useOnFocus';
import { useResource } from '@/lib/useResource';
import { Button, glass, IconButton, RoundButton } from '@/ui/Button';
import { useOverlay } from '@/ui/Overlay';
import { Empty, TabHeader } from '@/ui/Screen';
import { color, gutter, toneOf } from '@/ui/theme';
import { ToneProvider } from '@/ui/tone';

export default function Discover() {
  const me = useMe();
  const { setMe } = useSession();
  const { toast, sheet } = useOverlay();
  const safety = useSafety();
  const { top } = useSafeAreaInsets();
  const [deck, setDeck] = useState<Candidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [open, setOpen] = useState<Candidate | null>(null);
  const card = useRef<SwipeHandle>(null);
  const progress = useSharedValue(0);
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
  useEffect(() => {
    progress.set(0);
    flinging.current = false;
  }, [first?.id, progress]);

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
  const roomOf = (id: string) => rooms?.find((r) => r.seats.some((s) => s.userId === id))?.title;
  const tone = first ? toneOf(first.photos[0]?.url) : color;
  const setDeckTone = useContext(DeckTone);
  useEffect(() => setDeckTone(tone), [tone, setDeckTone]);
  const toFilters = () => router.push('/suzgec');
  const likeButton = (after?: () => void) => <Button title="Beğen" icon={Heart} iconColor={color.heart} height={64} style={{ flex: 1 }} onPress={() => { after?.(); act('like'); }} />;

  return (
    <View style={{ flex: 1 }}>
      {!first && <TabHeader title="Keşfet" right={<IconButton icon={SlidersHorizontal} label="Kimi göreceğini ayarla" onPress={toFilters} />} />}
      {!deck && !error && <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
      {error && !first && <Empty title="Liste açılamadı" text={error} action={<Button title="Yeniden dene" onPress={load} />} />}
      {deck && !first && !error && (
        <Empty title="Şimdilik herkesi gördün" text="Aralığı genişlet ya da bir masaya otur. Odalarda filtre yok, sohbet var."
          action={<View style={{ gap: 12 }}><Button title="Açık odalara bak" onPress={() => router.navigate('/odalar')} /><Button title="Aralığı genişlet" kind="quiet" onPress={toFilters} /></View>} />
      )}
      {first && (
        <ToneProvider tone={tone}>
          {deck[1] && <NextCard key={deck[1].id} person={deck[1]} room={roomOf(deck[1].id)} progress={progress} />}
          <SwipeCard key={first.id} ref={card} person={first} room={roomOf(first.id)} progress={progress} onSwiped={onSwiped} onOpen={() => setOpen(first)} onRoom={() => router.navigate('/odalar')} />
          <View style={[styles.top, { top: top + 22 }]}>
            {canUndo && <IconButton icon={RotateCcw} label="Son kaydırmayı geri al" tint="#fff" ground={glass} onPress={undo} />}
            <IconButton icon={SlidersHorizontal} label="Kimi göreceğini ayarla" tint="#fff" ground={glass} onPress={toFilters} />
          </View>
          <View style={styles.actions}>
            <RoundButton icon={X} label="Geç" size={64} onPress={() => act('pass')} />
            {likeButton()}
            <RoundButton icon={Star} label={`Süper beğen, ${me.superLikesLeft} hakkın var`} size={64} filled onPress={() => act('super')} />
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
              actions={<><RoundButton icon={X} label="Geç" size={64} onPress={() => { setOpen(null); act('pass'); }} />{likeButton(() => setOpen(null))}</>} />
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', right: 16, flexDirection: 'row', gap: 8 },
  actions: { position: 'absolute', left: gutter, right: gutter, bottom: 6, flexDirection: 'row', gap: 10 },
  modal: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
});
