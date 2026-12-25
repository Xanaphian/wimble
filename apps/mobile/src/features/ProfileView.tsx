import { INTENTS, DISTRICTS, labelOf, PROMPTS, type PublicProfile } from '@wimble/shared';
import { MapPin, Search } from '@/ui/icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { distance } from '@/lib/format';
import { Photo } from '@/ui/Photo';
import { color, radius } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

export function Facts({ person, km }: { person: Pick<PublicProfile, 'district' | 'intent'>; km?: number }) {
  return (
    <View style={styles.facts}>
      <View style={styles.fact}>
        <MapPin size={16} color={color.muted} strokeWidth={2.4} />
        <Txt v="small" c={color.muted}>{labelOf(DISTRICTS, person.district)}{km !== undefined && km >= 1 ? `, ${distance(km)}` : ''}</Txt>
      </View>
      <View style={styles.fact}>
        <Search size={16} color={color.muted} strokeWidth={2.4} />
        <Txt v="small" c={color.muted}>{labelOf(INTENTS, person.intent)}</Txt>
      </View>
    </View>
  );
}

export function PromptCard({ id, answer }: { id: string; answer: string }) {
  return (
    <View style={styles.prompt}>
      <Txt v="small" c={color.cherry}>{labelOf(PROMPTS, id)}</Txt>
      <Txt v="heading">{answer}</Txt>
    </View>
  );
}

/** Profil bölüm bölüm okunur: fotoğraf, söz, fotoğraf, söz. */
export function ProfileView({ person, km, footer }: { person: PublicProfile; km?: number; footer?: ReactNode }) {
  const [cover, ...rest] = person.photos;
  const [firstPrompt, ...prompts] = person.prompts;
  return (
    <View style={{ gap: 18 }}>
      {cover && <Photo url={cover.url} name={person.name} style={styles.photo} />}
      <View style={{ gap: 8 }}>
        <Txt v="title">{person.name}, {person.age}</Txt>
        <Facts person={person} km={km} />
      </View>
      {!!person.bio && <Txt style={{ fontSize: 17, lineHeight: 25 }}>{person.bio}</Txt>}
      {firstPrompt && <PromptCard {...firstPrompt} />}
      {person.interests.length > 0 && (
        <View style={styles.tags}>
          {person.interests.map((i) => <View key={i} style={styles.tag}><Txt v="small">{i}</Txt></View>)}
        </View>
      )}
      {Array.from({ length: Math.max(rest.length, prompts.length) }, (_, i) => (
        <View key={i} style={{ gap: 18 }}>
          {rest[i] && <Photo url={rest[i].url} name={person.name} style={styles.photo} />}
          {prompts[i] && <PromptCard {...prompts[i]} />}
        </View>
      ))}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.l },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  prompt: { backgroundColor: color.card, borderRadius: radius.m, padding: 18, gap: 6, borderWidth: 2, borderColor: color.line },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { backgroundColor: color.cherrySoft, paddingHorizontal: 13, paddingVertical: 8, borderRadius: radius.pill },
});
