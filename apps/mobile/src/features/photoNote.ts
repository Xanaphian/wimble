import { labelOf, PHOTO_RULES, type Me } from '@wimble/shared';

/** Sahibinin bilmesi gereken bir fotoğraf durumu varsa söyler. */
export function photoNote({ photos }: Pick<Me, 'photos'>): { title: string; text: string } | null {
  const has = (status: Me['photos'][number]['status']) => photos.some((p) => p.status === status);
  const removed = photos.find((p) => p.status === 'rejected');
  const why = removed?.rule ? `${labelOf(PHOTO_RULES, removed.rule)}. ` : '';
  if (has('ok')) return removed ? { title: 'Bir fotoğrafın kaldırıldı', text: `${why}Yalnızca sen görüyorsun.` } : null;
  if (has('waiting')) return { title: 'Fotoğrafın inceleniyor', text: 'Onaylanınca başkaları seni Keşfet’te görmeye başlar. Sen şimdiden herkesi görebilirsin.' };
  if (removed) return { title: 'Fotoğrafın kaldırıldı', text: `${why}Yeni bir fotoğraf ekleyene kadar Keşfet’te görünmezsin.` };
  return { title: 'Profilinde fotoğraf yok', text: 'Bir fotoğraf ekleyene kadar Keşfet’te görünmezsin.' };
}
