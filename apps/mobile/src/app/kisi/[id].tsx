import { ageFrom, type Candidate } from '@wimble/shared';
import { useLocalSearchParams } from 'expo-router';
import { Ellipsis, X } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileView } from '@/features/ProfileView';
import { useSafety } from '@/features/useSafety';
import { api, errorText } from '@/lib/api';
import { useMe } from '@/lib/session';
import { IconButton } from '@/ui/Button';
import { useOverlay } from '@/ui/Overlay';
import { Empty, goBack } from '@/ui/Screen';
import { color, gutter } from '@/ui/theme';

export default function Person() {
  const { id, oda } = useLocalSearchParams<{ id: string; oda?: string }>();
  const me = useMe();
  const { sheet } = useOverlay();
  const safety = useSafety();
  const { top, bottom } = useSafeAreaInsets();
  const isMe = id === me.id;
  const [person, setPerson] = useState<Candidate | null>(isMe ? { ...me, age: ageFrom(me.birthdate!), distanceKm: 0, superLikedYou: false } : null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!isMe) api.person(id).then(setPerson, (e) => setError(errorText(e)));
  }, [id, isMe]);
  return (
    <View style={{ flex: 1, backgroundColor: color.ground }}>
      <View style={{ paddingTop: top + 6, paddingHorizontal: 10, flexDirection: 'row', justifyContent: 'space-between' }}>
        <IconButton icon={X} label="Kapat" onPress={goBack} />
        {person && !isMe && <IconButton icon={Ellipsis} label="Seçenekler" onPress={() => sheet({ title: person.name, actions: safety(person, goBack, oda) })} />}
      </View>
      {error && <Empty title="Profil açılamadı" text={error} />}
      {!person && !error && <ActivityIndicator style={{ flex: 1 }} color={color.cherry} />}
      {person && <ScrollView contentContainerStyle={{ padding: gutter, paddingTop: 4, paddingBottom: bottom + 32 }}><ProfileView person={person} km={isMe ? undefined : person.distanceKm} /></ScrollView>}
    </View>
  );
}
