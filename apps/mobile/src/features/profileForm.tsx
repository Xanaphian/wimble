import {
  DISTRICTS, GENDERS, INTENTS, INTERESTS, LIMITS, PROMPTS, labelOf, type Me, type ProfileInput,
} from '@wimble/shared';
import * as ImagePicker from 'expo-image-picker';
import { ImageUp, Plus, Star, Trash2, X } from '@/ui/icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { glass, IconButton } from '@/ui/Button';
import { Chips, Field } from '@/ui/forms';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Photo } from '@/ui/Photo';
import { color, radius, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

type Props = { value: ProfileInput; onChange: (patch: Partial<ProfileInput>) => void };

export const toInput = (me: Me): ProfileInput => ({
  name: me.name, birthdate: me.birthdate ?? '', gender: me.gender, intent: me.intent, bio: me.bio,
  prompts: me.prompts, interests: me.interests, district: me.district, filters: me.filters,
});

export const GenderPicker = ({ value, onChange }: Props) =>
  <Chips options={GENDERS} value={[value.gender]} max={1} onChange={([gender]) => gender && onChange({ gender })} />;

export const InterestedInPicker = ({ value, onChange }: Props) => (
  <Chips options={GENDERS.map((g) => ({ id: g.id, label: g.plural }))} value={value.filters.interestedIn}
    onChange={(interestedIn) => onChange({ filters: { ...value.filters, interestedIn } })} />
);
export const IntentPicker = ({ value, onChange }: Props) =>
  <Chips options={INTENTS} value={[value.intent]} max={1} onChange={([intent]) => intent && onChange({ intent })} />;
export const DistrictPicker = ({ value, onChange }: Props) =>
  <Chips options={DISTRICTS} value={[value.district]} max={1} onChange={([district]) => district && onChange({ district })} />;
export const InterestPicker = ({ value, onChange }: Props) =>
  <Chips options={INTERESTS.map((i) => ({ id: i as string, label: i }))} value={value.interests} max={LIMITS.maxInterests} onChange={(interests) => onChange({ interests })} />;

export const BioField = ({ value, onChange }: Props) => (
  <Field label="Kısaca sen" value={value.bio} onChangeText={(bio) => onChange({ bio })} multiline maxLength={LIMITS.bio} counter
    placeholder="Seni tanıyan biri seni nasıl anlatır?" />
);

export function PromptEditor({ value, onChange }: Props) {
  const { sheet } = useOverlay();
  const free = PROMPTS.filter((p) => !value.prompts.some((v) => v.id === p.id));
  return (
    <View style={{ gap: 16 }}>
      {value.prompts.map((p) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field label={labelOf(PROMPTS, p.id)} value={p.answer} maxLength={LIMITS.promptAnswer} multiline style={{ minHeight: 78 }}
              onChangeText={(answer) => onChange({ prompts: value.prompts.map((v) => (v.id === p.id ? { ...v, answer } : v)) })} />
          </View>
          <IconButton icon={X} label="Soruyu kaldır" tint={color.muted} onPress={() => onChange({ prompts: value.prompts.filter((v) => v.id !== p.id) })} />
        </View>
      ))}
      {value.prompts.length < LIMITS.maxPrompts && (
        <Pressable accessibilityRole="button" style={styles.add}
          onPress={() => sheet({ title: 'Hangi soruya cevap vereceksin?', actions: free.map((p) => ({ label: p.label, onPress: () => onChange({ prompts: [...value.prompts, { id: p.id, answer: '' }] }) })) })}>
          <Plus size={20} color={color.accent} strokeWidth={2.6} />
          <Txt v="label" c={color.accent}>Soru ekle</Txt>
        </Pressable>
      )}
    </View>
  );
}

export function PhotoGrid() {
  const { me, setMe } = useSession();
  const { sheet } = useOverlay();
  const attempt = useAttempt();
  const [busy, setBusy] = useState(false);
  const photos = me?.photos ?? [];

  const add = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    const asset = picked.assets?.[0];
    if (!asset) return;
    setBusy(true);
    const next = await attempt(() => api.addPhoto({ uri: asset.uri, mimeType: asset.mimeType, file: asset.file }));
    if (next) setMe(next);
    setBusy(false);
  };
  const update = (work: () => Promise<Me>) => attempt(async () => setMe(await work()));

  return (
    <View style={styles.grid}>
      {Array.from({ length: LIMITS.maxPhotos }, (_, i) => {
        const photo = photos[i];
        if (photo) {
          return (
            <Pressable key={photo.id} accessibilityRole="button" accessibilityLabel={`${i + 1}. fotoğraf, seçenekler`} style={styles.slot}
              onPress={() => sheet({
                title: `${i + 1}. fotoğraf`,
                actions: [
                  ...(i > 0 ? [{ label: 'İlk sıraya al', icon: Star, onPress: () => update(() => api.makeFirstPhoto(photo.id)) }] : []),
                  { label: 'Fotoğrafı sil', icon: Trash2, danger: true, onPress: () => update(() => api.removePhoto(photo.id)) },
                ],
              })}>
              <Photo url={photo.url} name="Fotoğrafın" style={{ flex: 1, borderRadius: radius.m }} />
              {i === 0 && <View style={styles.first}><Txt v="tiny" c="#fff">İlk görünen</Txt></View>}
            </Pressable>
          );
        }
        const next = i === photos.length;
        return (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel="Fotoğraf ekle" disabled={busy} onPress={add} style={[styles.slot, styles.emptySlot, next && { borderColor: color.accent, backgroundColor: color.raised }]}>
            {next && busy ? <ActivityIndicator color={color.ink} /> : <ImageUp size={24} color={next ? color.accent : color.muted} strokeWidth={2.2} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { width: '31%', flexGrow: 1, aspectRatio: 3 / 4 },
  emptySlot: { borderRadius: radius.m, borderWidth: 2, borderStyle: 'dashed', borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  first: { position: 'absolute', left: 6, right: 6, bottom: 6, backgroundColor: glass, borderRadius: 10, paddingVertical: 4, alignItems: 'center' },
  add: { minHeight: 56, borderRadius: radius.m, borderWidth: 2, borderStyle: 'dashed', borderColor: color.line, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
}));
