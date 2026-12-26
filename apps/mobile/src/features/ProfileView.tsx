import { INTENTS, DISTRICTS, labelOf, PROMPTS, type PublicProfile, type Why } from '@wimble/shared';
import { BadgeCheck, Check, Ellipsis, X } from '@/ui/icons';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppearance, useGlass } from '@/lib/appearance';
import { distance } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Glass } from '@/ui/Glass';
import { glass, IconButton } from '@/ui/Button';
import { Avatar, Photo } from '@/ui/Photo';
import { whyText } from './why';
import { StatusBar } from '@/ui/StatusBar';
import { alpha, font, gutter, radius, relief, toneOf } from '@/ui/theme';
import { Fade, ToneProvider, TopShade, useTone } from '@/ui/tone';
import { Txt } from '@/ui/Txt';
import { VoiceIntroRow } from './VoiceIntro';

export const placeOf = (person: Pick<PublicProfile, 'district'>, km?: number) =>
  `${labelOf(DISTRICTS, person.district)}${km !== undefined && km >= 1 ? `, ${distance(km)}` : ''}`;

export function PromptCard({ id, answer }: { id: string; answer: string }) {
  const tone = useTone();
  return (
    <View style={[styles.prompt, { backgroundColor: tone.raised }]}>
      <Txt v="small" c={tone.accent}>{labelOf(PROMPTS, id)}</Txt>
      <Txt v="heading" c={tone.ink}>{answer}</Txt>
    </View>
  );
}

/** Kişinin kendi ağzından: yüzünün yanında konuşma balonu. */
function Speech({ id, answer, photo, name }: { id: string; answer: string; photo: string | null; name: string }) {
  const tone = useTone();
  return (
    <View style={styles.speech}>
      <Avatar url={photo} name={name} size={44} />
      <View style={[styles.bubble, { backgroundColor: tone.accent }]}>
        <Txt v="small" c={tone.onAccent} style={{ opacity: 0.8 }}>{labelOf(PROMPTS, id)}</Txt>
        <Txt v="title" c={tone.onAccent} style={{ fontSize: 25, lineHeight: 30, letterSpacing: -0.7 }}>{answer}</Txt>
      </View>
    </View>
  );
}

function Fact({ label, value, first, wide }: { label: string; value: string; first?: boolean; wide?: boolean }) {
  const tone = useTone();
  return (
    <View style={[styles.fact, wide && { flex: 1.35 }, !first && { borderLeftWidth: 1, borderColor: tone.line }]}>
      <Txt v="tiny" c={tone.muted}>{label}</Txt>
      <Txt v="strong" c={tone.ink} numberOfLines={2} style={{ lineHeight: 20 }}>{value}</Txt>
    </View>
  );
}

/** Profilin tamamı, dergi sayfası gibi: büyük kapak, künye, kendi sözleri, sözlerle iç içe fotoğraflar. */
export function ProfileView({ person, km, onClose, onMore, actions }: { person: PublicProfile & { why?: Why[] }; km?: number; onClose: () => void; onMore?: () => void; actions?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const width = Math.min(window.width, 480);
  const me = useMe();
  const { scheme } = useAppearance();
  const cam = useGlass();
  const [cover, ...rest] = person.photos;
  const [firstPrompt, ...prompts] = person.prompts;
  const tone = toneOf(cover?.url);
  const height = Math.round(Math.min(width * 1.32, window.height * 0.68));
  // Kapak yukarı kayınca ad üst çubuğa geçer; saat ve pil de temanın rengine döner.
  const [past, setPast] = useState(false);
  const shared = person.id === me.id ? [] : person.interests.filter((i) => me.interests.includes(i));
  const interests = [...shared, ...person.interests.filter((i) => !shared.includes(i))];
  const tint = past ? tone.ink : '#fff';
  const ground = past ? tone.raised : glass;
  return (
    <ToneProvider tone={tone}>
      <View style={{ flex: 1, backgroundColor: tone.ground }}>
        <StatusBar style={past && scheme === 'light' ? 'dark' : 'light'} />
        <ScrollView scrollEventThrottle={32} onScroll={(e) => setPast(e.nativeEvent.contentOffset.y > height - top - 120)} contentContainerStyle={{ paddingBottom: (actions ? 116 : 32) + bottom }}>
          <View style={{ height }}>
            <Photo url={cover?.url ?? null} name={person.name} style={{ height }} />
            <TopShade height={top + 64} />
            <Fade height={Math.round(height * 0.5)} color={tone.ground} />
            <Txt v="hero" c={tone.ink} numberOfLines={1} adjustsFontSizeToFit style={[styles.name, person.verified && { bottom: 66 }]}>{person.name} <Txt v="hero" c={tone.ink} style={styles.age}>{person.age}</Txt></Txt>
            {person.verified && <View style={styles.verified}><BadgeCheck size={18} color={tone.accent} strokeWidth={2.4} /><Txt v="small" c={tone.ink}>Selfie ile doğrulandı</Txt></View>}
          </View>
          <View style={styles.content}>
            <View style={[styles.facts, { backgroundColor: tone.raised }]}>
              <Fact first label="Nerede" value={labelOf(DISTRICTS, person.district)} />
              {km !== undefined && <Fact label="Uzaklık" value={km >= 1 ? `${km} km` : 'Çok yakın'} />}
              <Fact wide label="Aradığı" value={labelOf(INTENTS, person.intent)} />
            </View>
            {!!person.why?.length && (
              <View style={{ gap: 4 }}>
                <Txt v="small" c={tone.accent}>Neden karşında?</Txt>
                <Txt c={tone.ink}>{person.why.map(whyText).join(' ')}</Txt>
              </View>
            )}
            {!!person.bio && <Txt c={tone.ink} style={styles.bio}>{person.bio}</Txt>}
            {person.voiceIntro && <VoiceIntroRow name={person.name} intro={person.voiceIntro} />}
            {firstPrompt && <Speech {...firstPrompt} photo={cover?.url ?? null} name={person.name} />}
            {interests.length > 0 && (
              <View style={{ gap: 12 }}>
                <Txt v="heading" c={tone.ink}>{shared.length ? `${shared.length} ortak ilginiz var` : 'İlgi alanları'}</Txt>
                <View style={styles.tags}>
                  {interests.map((i) => {
                    const both = shared.includes(i);
                    return (
                      <View key={i} style={[styles.tag, { backgroundColor: both ? tone.ink : tone.card }]}>
                        {both && <Check size={15} color={tone.onAccent} strokeWidth={3.2} />}
                        <Txt v="strong" c={both ? tone.onAccent : tone.ink} style={{ fontSize: 15, lineHeight: 20 }}>{i}</Txt>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
            {Array.from({ length: Math.max(rest.length, prompts.length) }, (_, i) => {
              const photo = rest[i];
              const prompt = prompts[i];
              return (
                <View key={i}>
                  {photo && <Photo url={photo.url} name={person.name} style={styles.photo} />}
                  {prompt && (
                    <View style={[styles.note, { backgroundColor: tone.raised }, photo && { marginTop: -58, width: '86%', alignSelf: i % 2 ? 'flex-start' : 'flex-end' }]}>
                      <Txt v="small" c={tone.accent}>{labelOf(PROMPTS, prompt.id)}</Txt>
                      <Txt v="heading" c={tone.ink}>{prompt.answer}</Txt>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </ScrollView>
        <View style={[styles.bar, { paddingTop: top + 8 }, past && { backgroundColor: tone.ground }]} pointerEvents="box-none">
          <IconButton icon={X} label="Kapat" tint={tint} ground={ground} onPress={onClose} />
          {past && <Txt v="label" c={tone.ink} center numberOfLines={1} style={{ flex: 1 }}>{person.name} {person.age}</Txt>}
          {onMore ? <IconButton icon={Ellipsis} label="Seçenekler" tint={tint} ground={ground} onPress={onMore} /> : <View style={{ width: 44 }} />}
        </View>
        {actions && (
          <View style={[styles.actions, { paddingBottom: Math.max(bottom - 6, 12) }]} pointerEvents="box-none">
            <Fade height={(cam ? 92 : 118) + bottom} color={tone.ground} />
            <View style={[styles.dock, cam ? { boxShadow: 'none' } : { backgroundColor: tone.raised }]}>{cam && <Glass frost radius={33} tint={alpha(tone.card, 0.3)} />}{actions}</View>
          </View>
        )}
      </View>
    </ToneProvider>
  );
}

const styles = StyleSheet.create({
  name: { position: 'absolute', left: gutter, right: gutter, bottom: 46, fontSize: 58, lineHeight: 64, letterSpacing: -2.4 },
  verified: { position: 'absolute', left: gutter, bottom: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  age: { fontFamily: font.body, fontSize: 58, lineHeight: 64, letterSpacing: -2.4 },
  content: { paddingHorizontal: gutter, gap: 28, marginTop: -36 },
  facts: { flexDirection: 'row', borderRadius: 24, paddingVertical: 14, ...relief },
  fact: { flex: 1, paddingHorizontal: 13, gap: 3 },
  bio: { fontSize: 21, lineHeight: 30, letterSpacing: -0.2 },
  speech: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  bubble: { flex: 1, borderRadius: 28, borderBottomLeftRadius: 6, paddingHorizontal: 20, paddingVertical: 18, gap: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 15, paddingVertical: 10, borderRadius: radius.pill },
  photo: { width: '100%', aspectRatio: 4 / 5, borderRadius: 32 },
  note: { borderRadius: 26, padding: 20, gap: 6, ...relief },
  prompt: { borderRadius: radius.l, padding: 20, gap: 7 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 8 },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: gutter },
  dock: { flexDirection: 'row', gap: 8, padding: 6, borderRadius: 33, ...relief },
});
