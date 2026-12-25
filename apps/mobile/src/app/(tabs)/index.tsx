import type { Candidate, SwipeKind } from '@wimble/shared';
import { router } from 'expo-router';
import { ChevronDown, Ellipsis, Heart, RotateCcw, SlidersHorizontal, Star, X } from '@/ui/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileView } from '@/features/ProfileView';
import { NextCard, SwipeCard, type SwipeHandle } from '@/features/SwipeCard';
import { useSafety } from '@/features/useSafety';
import { api, errorText } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { useOnFocus } from '@/lib/useOnFocus';
import { Button, IconButton, RoundButton } from '@/ui/Button';
import { useOverlay } from '@/ui/Overlay';
import { Empty, TabHeader } from '@/ui/Screen';
import { color, gutter } from '@/ui/theme';

export default function Discover() {
  const me = useMe();
  const { setMe } = useSession();
  const { toast, sheet } = useOverlay();
  const safety = useSafety();
  const { bottom, top } = useSafeAreaInsets();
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

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title="Keşfet" right={<IconButton icon={SlidersHorizontal} label="Kimi göreceğini ayarla" onPress={() => router.push('/suzgec')} />} />
      {!deck && !error && <ActivityIndicator style={{ flex: 1 }} color={color.cherry} />}
      {error && !first && <Empty title="Liste açılamadı" text={error} action={<Button title="Yeniden dene" onPress={load} />} />}
      {deck && !first && !error && (
        <Empty title="Şimdilik herkesi gördün" text="Aralığı genişlet ya da bir masaya otur. Odalarda filtre yok, sohbet var."
          action={<View style={{ gap: 12 }}><Button title="Açık odalara bak" onPress={() => router.navigate('/odalar')} /><Button title="Aralığı genişlet" kind="light" onPress={() => router.push('/suzgec')} /></View>} />
      )}
      {first && (
        <>
          <View style={styles.deck}>
            {deck[1] && <NextCard key={deck[1].id} person={deck[1]} progress={progress} />}
            <SwipeCard key={first.id} ref={card} person={first} progress={progress} onSwiped={onSwiped} onOpen={() => setOpen(first)} />
          </View>
          <View style={styles.actions}>
            <RoundButton icon={RotateCcw} label="Son kaydırmayı geri al" size={50} tint={color.muted} disabled={!canUndo} onPress={undo} />
            <RoundButton icon={X} label="Geç" size={66} tint={color.ink} onPress={() => act('pass')} />
            <RoundButton icon={Heart} label="Beğen" kind="primary" size={78} filled onPress={() => act('like')} />
            <RoundButton icon={Star} label={`Süper beğen, ${me.superLikesLeft} hakkın var`} kind="gold" size={50} filled onPress={() => act('super')} />
          </View>
        </>
      )}
      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)} transparent>
        {open && (
          <View style={styles.modal}>
            <View style={[styles.modalBar, { paddingTop: top + 6 }]}>
              <IconButton icon={ChevronDown} label="Kapat" onPress={() => setOpen(null)} />
              <IconButton icon={Ellipsis} label="Seçenekler" onPress={() => {
                const person = open;
                setOpen(null);
                sheet({ title: person.name, actions: safety(person, () => setDeck((d) => (d ?? []).filter((p) => p.id !== person.id))) });
              }} />
            </View>
            <ScrollView contentContainerStyle={{ padding: gutter, paddingTop: 4, paddingBottom: 28 }}>
              <ProfileView person={open} km={open.distanceKm} />
            </ScrollView>
            <View style={[styles.actions, styles.modalActions, { paddingBottom: bottom + 12 }]}>
              <RoundButton icon={X} label="Geç" size={66} tint={color.ink} onPress={() => { setOpen(null); act('pass'); }} />
              <RoundButton icon={Heart} label="Beğen" kind="primary" size={78} filled onPress={() => { setOpen(null); act('like'); }} />
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  deck: { flex: 1, marginHorizontal: 14, zIndex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16, paddingTop: 16, paddingBottom: 12 },
  modalActions: { paddingTop: 12, borderTopWidth: 1, borderColor: color.line, backgroundColor: color.card },
  modal: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: color.ground },
  modalBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10 },
});
