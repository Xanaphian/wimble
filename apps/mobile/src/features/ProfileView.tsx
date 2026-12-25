import { INTENTS, DISTRICTS, labelOf, PROMPTS, type PublicProfile } from '@wimble/shared';
import { Ellipsis, MapPin, Search, X } from '@/ui/icons';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppearance } from '@/lib/appearance';
import { distance } from '@/lib/format';
import { glass, IconButton } from '@/ui/Button';
import { Photo } from '@/ui/Photo';
import { StatusBar } from '@/ui/StatusBar';
import { gutter, radius, toneOf } from '@/ui/theme';
import { Curve, ToneProvider, TopShade, useTone } from '@/ui/tone';
import { Txt } from '@/ui/Txt';

export const placeOf = (person: Pick<PublicProfile, 'district'>, km?: number) =>
  `${labelOf(DISTRICTS, person.district)}${km !== undefined && km >= 1 ? `, ${distance(km)}` : ''}`;

export function PromptCard({ id, answer }: { id: string; answer: string }) {
  const tone = useTone();
  return (
    <View style={[styles.prompt, { backgroundColor: tone.raised }]}>
      <Txt v="small" c={tone.accent}>{labelOf(PROMPTS, id)}</Txt>
      <Txt v="heading">{answer}</Txt>
    </View>
  );
}

/** Profilin tamamı, kişinin kendi tonunda. Bölüm bölüm okunur: fotoğraf, söz, fotoğraf, söz. */
export function ProfileView({ person, km, onClose, onMore, actions }: { person: PublicProfile; km?: number; onClose: () => void; onMore?: () => void; actions?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, 480);
  const [cover, ...rest] = person.photos;
  const [firstPrompt, ...prompts] = person.prompts;
  const tone = toneOf(cover?.url);
  const height = width * 1.16;
  const { scheme } = useAppearance();
  // Saat ve pil fotoğrafın üstünde beyaz, fotoğraf yukarı kayınca temanın renginde.
  const [past, setPast] = useState(false);
  return (
    <ToneProvider tone={tone}>
      <View style={{ flex: 1, backgroundColor: tone.ground }}>
        <StatusBar style={past && scheme === 'light' ? 'dark' : 'light'} />
        <ScrollView scrollEventThrottle={32} onScroll={(e) => setPast(e.nativeEvent.contentOffset.y > height - 90)} contentContainerStyle={{ paddingBottom: (actions ? 108 : 32) + bottom }}>
          <View style={{ height }}>
            <Photo url={cover?.url ?? null} name={person.name} style={{ height: height - 4 }} />
            <TopShade height={top + 64} />
            <Curve width={width} height={150} depth={52} fade={98} tone={{ ...tone, card: tone.ground }} />
          </View>
          <View style={styles.content}>
            <View style={{ gap: 8, alignItems: 'center' }}>
              <Txt v="hero" center>{person.name} <Txt v="hero" style={styles.age}>{person.age}</Txt></Txt>
              <View style={styles.facts}>
                <View style={styles.fact}><MapPin size={16} color={tone.muted} strokeWidth={2.4} /><Txt v="small" c={tone.muted}>{placeOf(person, km)}</Txt></View>
                <View style={styles.fact}><Search size={16} color={tone.muted} strokeWidth={2.4} /><Txt v="small" c={tone.muted}>{labelOf(INTENTS, person.intent)}</Txt></View>
              </View>
            </View>
            {!!person.bio && <Txt center style={{ fontSize: 18, lineHeight: 27 }}>{person.bio}</Txt>}
            {firstPrompt && <PromptCard {...firstPrompt} />}
            {person.interests.length > 0 && (
              <View style={styles.tags}>
                {person.interests.map((i) => <View key={i} style={[styles.tag, { borderColor: tone.line }]}><Txt v="small">{i}</Txt></View>)}
              </View>
            )}
            {Array.from({ length: Math.max(rest.length, prompts.length) }, (_, i) => (
              <View key={i} style={{ gap: 20 }}>
                {rest[i] && <Photo url={rest[i].url} name={person.name} style={styles.photo} />}
                {prompts[i] && <PromptCard {...prompts[i]} />}
              </View>
            ))}
          </View>
        </ScrollView>
        {past && <View style={[StyleSheet.absoluteFill, { bottom: undefined, height: top, backgroundColor: tone.ground }]} pointerEvents="none" />}
        <View style={[styles.bar, { top: top + 10 }]} pointerEvents="box-none">
          <IconButton icon={X} label="Kapat" tint="#fff" ground={glass} onPress={onClose} />
          {onMore && <IconButton icon={Ellipsis} label="Seçenekler" tint="#fff" ground={glass} onPress={onMore} />}
        </View>
        {actions && <View style={[styles.actions, { backgroundColor: tone.ground, paddingBottom: bottom + 14 }]}>{actions}</View>}
      </View>
    </ToneProvider>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, gap: 20, marginTop: -26 },
  age: { fontFamily: 'Figtree_500Medium' },
  photo: { width: '100%', aspectRatio: 4 / 5, borderRadius: radius.l },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 4 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  prompt: { borderRadius: radius.l, padding: 20, gap: 7 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  tag: { borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill },
  bar: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: gutter, paddingTop: 14 },
});
