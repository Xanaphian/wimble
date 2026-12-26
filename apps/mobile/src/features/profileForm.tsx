import {
  GENDERS, INTENTS, INTERESTS, LIMITS, PHOTO_RULES, PROMPTS, REJECTED_PHOTO_DAYS, labelOf, type Me, type ProfileInput,
} from '@wimble/shared';
import * as ImagePicker from 'expo-image-picker';
import { PlacePicker } from '@/features/PlacePicker';
import { Plus, Star, Trash2, X } from '@/ui/icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { glass, IconButton } from '@/ui/Button';
import { Chips, Field } from '@/ui/forms';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Photo } from '@/ui/Photo';
import { alpha, color, radius, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

const GAP = 10;

/** Kayıtta cinsiyet ve yer seçilmeden boş durur; hazır bir seçim yanlışlıkla geçilmesin. */
type Props = { value: ProfileInput; empty?: boolean; onChange: (patch: Partial<ProfileInput>) => void };

export const toInput = (me: Me): ProfileInput => ({
  name: me.name, birthdate: me.birthdate ?? '', gender: me.gender, intent: me.intent, bio: me.bio,
  prompts: me.prompts, interests: me.interests, district: me.district, filters: me.filters,
});

export const GenderPicker = ({ value, empty, onChange }: Props) =>
  <Chips options={GENDERS} value={empty ? [] : [value.gender]} max={1} onChange={([gender]) => gender && onChange({ gender })} />;

export const InterestedInPicker = ({ value, onChange }: Props) => (
  <Chips options={GENDERS.map((g) => ({ id: g.id, label: g.plural }))} value={value.filters.interestedIn}
    onChange={(interestedIn) => onChange({ filters: { ...value.filters, interestedIn } })} />
);
export const IntentPicker = ({ value, onChange }: Props) =>
  <Chips options={INTENTS} value={[value.intent]} max={1} onChange={([intent]) => intent && onChange({ intent })} />;
export const DistrictPicker = ({ value, empty, onChange }: Props) =>
  <PlacePicker value={value.district} empty={empty} onChange={(district) => onChange({ district })} />;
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
  const firstSeen = photos.findIndex((p) => p.status === 'ok');
  const removed = photos.filter((p) => p.status === 'rejected');

  const add = async () => {
    const picked = await attempt(() => ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 }));
    const asset = picked?.assets?.[0];
    if (!asset) return;
    setBusy(true);
    const next = await attempt(() => api.addPhoto({ uri: asset.uri, mimeType: asset.mimeType, file: asset.file }));
    if (next) setMe(next);
    setBusy(false);
  };
  const update = (work: () => Promise<Me>) => attempt(async () => setMe(await work()));

  // İlk fotoğraf iki sıra, iki sütun kaplar; ötekiler sağına ve altına dizilir.
  const [width, setWidth] = useState(0);
  const unit = Math.floor((width - 2 * GAP) / 3);
  const tall = Math.round(unit * 1.22);
  const place = (i: number) => {
    const [col, row] = i === 0 ? [0, 0] : i < 3 ? [2, i - 1] : [i - 3, 2];
    const span = i === 0 ? 2 : 1;
    return { position: 'absolute' as const, left: col! * (unit + GAP), top: row! * (tall + GAP), width: unit * span + GAP * (span - 1), height: tall * span + GAP * (span - 1) };
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={{ height: 3 * tall + 2 * GAP }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && Array.from({ length: LIMITS.maxPhotos }, (_, i) => {
          const photo = photos[i];
          if (photo) {
            const gone = photo.status === 'rejected';
            const badge = gone ? 'Kaldırıldı' : photo.status === 'waiting' ? 'İnceleniyor' : i === firstSeen ? 'İlk görünen' : null;
            return (
              <Pressable key={photo.id} accessibilityRole="button" accessibilityLabel={`${i + 1}. fotoğraf, ${badge ? `${badge.toLocaleLowerCase('tr')}, ` : ''}seçenekler`} style={place(i)}
                onPress={() => sheet({
                  title: gone ? 'Bu fotoğraf kaldırıldı' : `${i + 1}. fotoğraf`,
                  text: gone ? `${photo.rule ? `${labelOf(PHOTO_RULES, photo.rule)}. ` : ''}Başkaları görmüyor, en geç ${REJECTED_PHOTO_DAYS} gün içinde silinir.` : undefined,
                  actions: [
                    ...(i > 0 && !gone ? [{ label: 'İlk sıraya al', icon: Star, onPress: () => update(() => api.makeFirstPhoto(photo.id)) }] : []),
                    { label: 'Fotoğrafı sil', icon: Trash2, danger: true, onPress: () => update(() => api.removePhoto(photo.id)) },
                  ],
                })}>
                <Photo url={photo.url} name="Fotoğrafın" style={{ flex: 1, borderRadius: radius.m, opacity: gone ? 0.35 : 1 }} />
                {badge && <View style={styles.first}><Txt v="tiny" c="#fff">{badge}</Txt></View>}
              </Pressable>
            );
          }
          const next = i === photos.length;
          return (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel="Fotoğraf ekle" disabled={busy} onPress={add} style={[styles.emptySlot, place(i), next && { backgroundColor: alpha(color.accent, 0.2) }]}>
              {next && busy ? <ActivityIndicator color={color.ink} /> : <Plus size={next ? 28 : 22} color={next ? color.accent : color.muted} strokeWidth={2.4} />}
            </Pressable>
          );
        })}
      </View>
      {photos.some((p) => p.status === 'waiting') && <Txt v="small" c={color.muted}>Yeni fotoğraflara bir insan bakar. Onaylanınca başkaları da görür.</Txt>}
      {removed.length > 0 && <Txt v="small" c={color.muted}>{removed.length > 1 ? `${removed.length} fotoğrafın` : 'Bir fotoğrafın'} kaldırıldı. Nedenini görmek için üstüne dokun.</Txt>}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  emptySlot: { borderRadius: radius.m, backgroundColor: alpha(color.raised, 0.55), boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  first: { position: 'absolute', left: 10, bottom: 10, backgroundColor: glass, borderRadius: 12, paddingVertical: 5, paddingHorizontal: 11 },
  add: { minHeight: 54, borderRadius: 27, backgroundColor: alpha(color.accent, 0.16), flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
}));
