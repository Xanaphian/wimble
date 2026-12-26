import { ageFrom, type Candidate } from '@wimble/shared';
import { useLocalSearchParams } from 'expo-router';
import { X } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileView } from '@/features/ProfileView';
import { useSafety } from '@/features/useSafety';
import { api, errorText } from '@/lib/api';
import { useInbox } from '@/lib/inbox';
import { useMe } from '@/lib/session';
import { Button, IconButton, RoundButton } from '@/ui/Button';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Empty, goBack } from '@/ui/Screen';
import { color } from '@/ui/theme';

export default function Person() {
  const { id, oda, yanit } = useLocalSearchParams<{ id: string; oda?: string; yanit?: string }>();
  const me = useMe();
  const { sheet } = useOverlay();
  const safety = useSafety();
  const { top } = useSafeAreaInsets();
  const isMe = id === me.id;
  const [person, setPerson] = useState<Candidate | null>(isMe ? { ...me, photos: me.photos.filter((p) => p.status !== 'rejected'), age: ageFrom(me.birthdate!), distanceKm: 0, superLikedYou: false } : null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!isMe) api.person(id).then(setPerson, (e) => setError(errorText(e)));
  }, [id, isMe]);
  const { refreshLikes } = useInbox();
  const attempt = useAttempt();
  const [busy, setBusy] = useState(false);
  // Seni beğenen birine buradan yanıt verilir.
  const answer = async (kind: 'like' | 'pass') => {
    if (busy) return;
    setBusy(true);
    const done = await attempt(() => api.swipe(id, kind));
    setBusy(false);
    if (!done) return;
    void refreshLikes();
    goBack();
  };
  if (person) {
    return (
      <ProfileView person={person} km={isMe ? undefined : person.distanceKm} onClose={() => goBack()}
        onMore={isMe ? undefined : () => sheet({ title: person.name, actions: safety(person, goBack, oda) })}
        actions={yanit ? <><RoundButton icon={X} label="Geç" size={54} onPress={() => void answer('pass')} /><Button title="Sen de beğen" heart height={54} busy={busy} style={{ flex: 1 }} onPress={() => void answer('like')} /></> : undefined} />
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: color.ground }}>
      <View style={{ paddingTop: top + 10, paddingHorizontal: 14 }}><IconButton icon={X} label="Kapat" onPress={() => goBack()} /></View>
      {error ? <Empty title="Profil açılamadı" text={error} /> : <ActivityIndicator style={{ flex: 1 }} color={color.ink} />}
    </View>
  );
}
