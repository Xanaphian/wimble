import type { Me, ProfileInput } from '@wimble/shared';

/** Profilin ne kadarı dolu ve sırada ne var. Ağırlıklar toplamı 100. */
export function completeness(me: Pick<Me, 'photos'> & Pick<ProfileInput, 'bio' | 'prompts' | 'interests'>) {
  const answered = me.prompts.filter((p) => p.answer.trim()).length;
  const parts = [
    { weight: 40, have: me.photos.filter((p) => p.status !== 'rejected').length, need: 3, todo: (left: number) => `${left} fotoğraf daha ekle` },
    { weight: 20, have: me.bio.trim() ? 1 : 0, need: 1, todo: () => 'Kendini bir iki cümleyle anlat' },
    { weight: 25, have: answered, need: 3, todo: (left: number) => `${left} soruya daha cevap ver` },
    { weight: 15, have: me.interests.length, need: 5, todo: (left: number) => `${left} ilgi alanı daha seç` },
  ];
  const percent = Math.round(parts.reduce((sum, p) => sum + (p.weight * Math.min(p.have, p.need)) / p.need, 0));
  const next = parts.find((p) => p.have < p.need);
  return { percent, next: next ? next.todo(next.need - next.have) : null };
}
