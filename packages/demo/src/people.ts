import type { DistrictId, Gender, Intent, PromptAnswer, RoomTopic } from '@wimble/shared';

export type DemoPerson = {
  name: string; age: number; gender: Gender; intent: Intent; district: DistrictId; bio: string;
  interests: string[]; prompts: PromptAnswer[]; /** photos/ klasöründeki dosya adının başı: <photo>-1.jpg, <photo>-2.jpg */
  photo: string;
  /** Fotoğrafın baskın rengi; sunucudaki photoHue ile ölçüldü. */
  hue: number | null;
  /** Sesli tanıtımda söylediği. Önizlemede cihazın kendi okuma sesi okur. */
  says: string;
};

export const PEOPLE: DemoPerson[] = [
  {
    name: 'Defne', photo: 'defne', hue: 55, age: 27, gender: 'woman', intent: 'open', district: 'moda',
    bio: 'Gündüz mimarım, akşamları seramik çamuruna bulanıyorum. Vapurda hep dışarıda otururum.',
    says: 'Selam, ben Defne. Şu an üstüm başım çamur, çünkü üçüncü kupam da yamuk çıktı. Yamuk kupadan kahve içmeyi dert etmiyorsan iyi anlaşırız.',
    interests: ['Kahve', 'Resim', 'Yürüyüş', 'Plak', 'Kediler'],
    prompts: [{ id: 'sunday', answer: 'Moda sahilinde yürüyüş, geç kahvaltı, kimseye cevap vermeden kitap.' }, { id: 'talk', answer: 'Neden bütün güzel apartmanların adı kadın adı.' }],
  },
  {
    name: 'Kerem', photo: 'kerem', hue: 245, age: 29, gender: 'man', intent: 'serious', district: 'besiktas',
    bio: 'Ses mühendisiyim. Bir mekâna girince önce akustiğine bakarım, sonra menüye.',
    says: 'Merhaba, Kerem ben. Bu kaydı dört kez aldım, çünkü mutfakta yankı vardı. Evet, böyle biriyim. Konsere giderken kulak tıkacını da ben getiririm.',
    interests: ['Konser', 'Müzik yapmak', 'Plak', 'Futbol', 'Meyhane'],
    prompts: [{ id: 'song', answer: 'Selda Bağcan, Yaz Gazeteci Yaz. Üç haftadır.' }, { id: 'green', answer: 'Konserde telefonunu cebinden çıkarmıyorsan.' }],
  },
  {
    name: 'Zeynep', photo: 'zeynep', hue: 245, age: 25, gender: 'woman', intent: 'serious', district: 'uskudar',
    bio: 'Çocuk kitapları çiziyorum. Kuzguncuk’ta bir sokağı tek tek kapılarıyla çizme projem var.',
    says: 'Ben Zeynep. Bugün bir kapı çizdim, teyze pencereden çıkıp çay verdi. İşimin en güzel yanı bu. Seninki ne?',
    interests: ['Resim', 'Kitap', 'Fotoğraf', 'Kahve', 'Seyahat'],
    prompts: [{ id: 'spot', answer: 'Fethi Paşa Korusu’nun en üst bankı.' }, { id: 'secret', answer: 'Tek nefeste altı tekerleme.' }],
  },
  {
    name: 'Mert', photo: 'mert', hue: 265, age: 31, gender: 'man', intent: 'open', district: 'cihangir',
    bio: 'Belgesel kurgucusu. Sabahları koşar, geceleri render beklerim.',
    says: 'Mert ben. Sabah altıda koşuyorum ama kimseyi peşimden sürüklemem, söz. Sonrasındaki kahvaltıya beklerim.',
    interests: ['Sinema', 'Koşu', 'Kahve', 'Podcast', 'Köpekler'],
    prompts: [{ id: 'table', answer: 'En son hangi filmden yarıda çıktın?' }, { id: 'sunday', answer: 'Erken koşu, uzun simit kuyruğu, daha uzun film.' }],
  },
  {
    name: 'Elif', photo: 'elif', hue: 45, age: 28, gender: 'woman', intent: 'casual', district: 'izmir',
    bio: 'Pastacıyım, yani sabah beşte uyanığım. Akşam planı teklif ederken bunu hesaba kat.',
    says: 'Merhaba, ben Elif. Sabah beşte kalkıyorum, akşam onda pilim bitiyor. Arada kalan zamanda dans ederim, bir de sana ekler getiririm.',
    interests: ['Yemek yapmak', 'Dans', 'Bisiklet', 'Seyahat', 'Dizi'],
    prompts: [{ id: 'green', answer: 'Son dilimi bana bırakıyorsan.' }, { id: 'secret', answer: 'Kokudan un markası bilirim.' }],
  },
  {
    name: 'Ozan', photo: 'ozan', hue: null, age: 26, gender: 'man', intent: 'friends', district: 'kadikoy',
    bio: 'Oyun tasarımcısı. Masa oyunu getirip kuralları anlatırken yorulan kişi benim.',
    says: 'Selam, Ozan. Tavlada iddialıyım ama yenilince de çayları ben ısmarlarım. Önce arkadaş olalım, gerisi kendiliğinden gelir.',
    interests: ['Oyun', 'Tavla', 'Bisiklet', 'Kediler', 'Teknoloji'],
    prompts: [{ id: 'talk', answer: 'Tavlada zar mı, ustalık mı.' }, { id: 'spot', answer: 'Yeldeğirmeni’nde duvar resimlerinin arası.' }],
  },
  {
    name: 'İpek', photo: 'ipek', hue: 25, age: 30, gender: 'woman', intent: 'open', district: 'nisantasi',
    bio: 'Çevirmenim. Üç dilde kavga edebilir, tek dilde özür dilerim.',
    says: 'Ben İpek. Bana iyi bir kitap öner, ben de sana şehirde kimsenin bilmediği bir avlu göstereyim. Adil bir takas bence.',
    interests: ['Kitap', 'Tiyatro', 'Yoga', 'Meyhane', 'Sinema'],
    prompts: [{ id: 'talk', answer: 'Çevrilemeyen kelimeler. “Gönül” mesela.' }, { id: 'table', answer: 'Hangi kelimeyi yanlış biliyordun yıllarca?' }],
  },
  {
    name: 'Baran', photo: 'baran', hue: 255, age: 33, gender: 'man', intent: 'serious', district: 'balat',
    bio: 'Ahşap atölyem var. Yaptığım sandalyeye oturmadan kimseyle ciddi konuşmam.',
    says: 'Merhaba, Baran. Uzun sofraları, uzun lafları severim. Telefonu masaya ters koyanlardanım. Gerisini yüz yüze anlatırım.',
    interests: ['Kamp', 'Müzik yapmak', 'Yemek yapmak', 'Köpekler', 'Yürüyüş'],
    prompts: [{ id: 'sunday', answer: 'Fener’de kahvaltı, atölyede radyo.' }, { id: 'secret', answer: 'Annemden iyi mantı kapatırım, ona söylemeyin.' }],
  },
  {
    name: 'Selin', photo: 'selin', hue: 55, age: 24, gender: 'woman', intent: 'friends', district: 'ankara',
    bio: 'Tıp öğrencisiyim. Uyku düzenim yok ama sohbetim var.',
    says: 'Selam, ben Selin. Ankaralıyım, denizi özlüyorum ama kabul etmiyorum. Bana en son neye çok güldüğünü anlat.',
    interests: ['Podcast', 'Dizi', 'Koşu', 'Konser', 'Gönüllülük'],
    prompts: [{ id: 'green', answer: 'Sesli mesajı iki dakikayı geçmiyorsa.' }, { id: 'song', answer: 'Manuş Baba’dan ne çıkarsa.' }],
  },
  {
    name: 'Deniz', photo: 'deniz', hue: 265, age: 28, gender: 'nonbinary', intent: 'open', district: 'kuzguncuk',
    bio: 'Podcast yapıyorum, konusu şehirdeki sesler. Martılar başrolde.',
    says: 'Ben Deniz. Sesimi duyanlar radyocu musun diyor, değilim. Ama vapurda sana martıların dedikodusunu seslendirebilirim.',
    interests: ['Podcast', 'Fotoğraf', 'Yürüyüş', 'Plak', 'Tiyatro'],
    prompts: [{ id: 'talk', answer: 'Çocukluğunun sokağı nasıl bir ses çıkarırdı.' }, { id: 'spot', answer: 'Kuzguncuk bostanı, akşamüstü.' }],
  },
];

/** Oda sahipleri ve oturanlar PEOPLE sırasıyla. */
export const ROOMS: { title: string; topic: RoomTopic; entry: 'open' | 'approval'; capacity: number; seats: number[]; lines: [number, string][] }[] = [
  {
    title: 'Uyku tutmayanlar masası', topic: 'gece', entry: 'open', capacity: 8, seats: [0, 1, 3, 8],
    lines: [[3, 'Render %41, buradayım bir süre'], [8, 'Nöbet çıkışı uyuyamadım, biri bir şey anlatsın'], [0, 'Çay koydum, gelen kendi bardağını getirsin']],
  },
  { title: 'Vapurda çalınacak 10 şarkı', topic: 'muzik', entry: 'open', capacity: 6, seats: [9, 7, 4], lines: [[7, 'Birincisi belli: Gülpembe'], [4, 'İtiraz yok']] },
  { title: 'Yarıda bıraktığın film?', topic: 'film', entry: 'approval', capacity: 5, seats: [6, 5], lines: [[5, 'Hepsini bitiren biriyim, utanıyorum']] },
];
