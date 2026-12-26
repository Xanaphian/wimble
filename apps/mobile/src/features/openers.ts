import type { Me, PublicProfile } from '@wimble/shared';

/** Her ilgi alanı için kolay yanıtlanan, evet ya da hayırla bitmeyen bir soru. */
const QUESTIONS: Record<string, string> = {
  'Kahve': 'Şehirde en iyi kahveyi sence kim yapıyor?',
  'Konser': 'Bugüne kadar gittiğin en iyi konser hangisiydi?',
  'Sinema': 'Son izlediklerin içinde aklında kalan film hangisi?',
  'Yürüyüş': 'Yürümeyi en sevdiğin yol neresi?',
  'Yemek yapmak': 'Misafire yaptığın, hiç şaşmayan yemeğin ne?',
  'Kitap': 'Şu an elindeki kitap ne, nasıl gidiyor?',
  'Fotoğraf': 'En çok neyin fotoğrafını çekiyorsun?',
  'Yoga': 'Yogaya nasıl başladın?',
  'Koşu': 'Koşarken ne dinliyorsun?',
  'Bisiklet': 'Bisikletle gittiğin en güzel rota hangisi?',
  'Oyun': 'Şu sıralar en çok hangi oyunu oynuyorsun?',
  'Tiyatro': 'Bu sezon hangi oyunu izlemeliyim?',
  'Seyahat': 'Yeniden gitmek istediğin yer neresi?',
  'Kamp': 'En son nerede kamp yaptın?',
  'Dans': 'Hangi şarkı çalınca yerinde duramazsın?',
  'Müzik yapmak': 'Ne çalıyorsun, ne zamandır?',
  'Resim': 'En son ne çizdin?',
  'Futbol': 'Hangi maçı hiç unutmadın?',
  'Yüzme': 'Yüzmeyi en sevdiğin koy neresi?',
  'Kediler': 'En sevdiğin kedi hikâyen hangisi?',
  'Köpekler': 'En sevdiğin köpek cinsi hangisi, neden?',
  'Podcast': 'Bana tek bir podcast bölümü önersen hangisi olurdu?',
  'Plak': 'Şu sıralar en çok hangi plağı dinliyorsun?',
  'Meyhane': 'Mezelerden vazgeçilmezin hangisi?',
  'Dizi': 'Bu aralar hangi diziye takıldın?',
  'Teknoloji': 'Bu aralar seni heyecanlandıran yeni bir şey var mı?',
  'Gönüllülük': 'Nerede gönüllüsün, nasıl başladın?',
  'Tavla': 'Tavlada en çok kime yeniliyorsun?',
};

/** Boş sohbet için soru önerileri. Önce ikinizin de sevdiği şeyler, sonra onun sevdikleri. */
export function openersFor(me: Pick<Me, 'interests'>, person: Pick<PublicProfile, 'interests'>, count = 3): { interest: string; shared: boolean; text: string }[] {
  const shared = person.interests.filter((i) => me.interests.includes(i));
  return [...shared, ...person.interests.filter((i) => !shared.includes(i))]
    .filter((i) => QUESTIONS[i]).slice(0, count).map((interest) => ({ interest, shared: shared.includes(interest), text: QUESTIONS[interest]! }));
}
