import { INTENTS, labelOf, type Why } from '@wimble/shared';

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ve ${items.at(-1)}`);

/** Kişinin neden karşına çıktığı, birer cümleyle. */
export function whyText(why: Why): string {
  switch (why.kind) {
    case 'pick': return 'Bugün ikinizi eşleştirdik, sen de onun karşısına ilk sırada çıkıyorsun.';
    case 'met': return why.room ? `“${why.room}” masasında birlikte oturdunuz.` : 'Aynı masada oturdunuz.';
    case 'common': return why.interests.length > 1 ? `İkiniz de şunları seviyorsunuz: ${list(why.interests)}.` : `İkinizin de ilgi alanında ${why.interests[0]} var.`;
    case 'intent': return `İkiniz de aynı şeyi arıyorsunuz: ${labelOf(INTENTS, why.intent).toLocaleLowerCase('tr')}.`;
    case 'taste': return `İlgi alanında ${why.interest} olanları sık beğeniyorsun.`;
    case 'new': return 'Wimble’a yeni katıldı.';
    case 'again': return 'Daha önce geçmiştin, yeni kimse kalmayınca yeniden çıktı.';
  }
}
