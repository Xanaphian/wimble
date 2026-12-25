import type { DistrictId, Gender, Intent, PromptAnswer, RoomTopic } from '@wimble/shared';
import type { Look } from './portraits.ts';

export type DemoPerson = {
  name: string; age: number; gender: Gender; intent: Intent; district: DistrictId; bio: string;
  interests: string[]; prompts: PromptAnswer[]; looks: [Look, Look];
};

const [cherry, pist, ink, blush, sky, sand, teal, plum] = ['#b3123f', '#c5dc7e', '#2a0a18', '#f4c9d3', '#a9cbe0', '#e9d3ac', '#1f6f6b', '#6b2145'];

export const PEOPLE: DemoPerson[] = [
  {
    name: 'Defne', age: 27, gender: 'woman', intent: 'open', district: 'moda',
    bio: 'Gündüz mimarım, akşamları seramik çamuruna bulanıyorum. Vapurda hep dışarıda otururum.',
    interests: ['Kahve', 'Resim', 'Yürüyüş', 'Plak', 'Kediler'],
    prompts: [{ id: 'sunday', answer: 'Moda sahilinde yürüyüş, geç kahvaltı, kimseye cevap vermeden kitap.' }, { id: 'talk', answer: 'Neden bütün güzel apartmanların adı kadın adı.' }],
    looks: [
      { skin: '#eebf9c', hair: '#5a2a1c', style: 'wavy', top: teal, bg: [blush, '#e79bb0', cherry], scene: 'sun', earrings: pist, tilt: -4 },
      { skin: '#eebf9c', hair: '#5a2a1c', style: 'bun', top: cherry, collar: 'turtle', bg: [sky, '#7fb0cd', '#fff'], scene: 'window', earrings: pist, tilt: 3 },
    ],
  },
  {
    name: 'Kerem', age: 29, gender: 'man', intent: 'serious', district: 'besiktas',
    bio: 'Ses mühendisiyim. Bir mekâna girince önce akustiğine bakarım, sonra menüye.',
    interests: ['Konser', 'Müzik yapmak', 'Plak', 'Futbol', 'Meyhane'],
    prompts: [{ id: 'song', answer: 'Selda Bağcan, Yaz Gazeteci Yaz. Üç haftadır.' }, { id: 'green', answer: 'Konserde telefonunu cebinden çıkarmıyorsan.' }],
    looks: [
      { skin: '#dba67f', hair: '#241712', style: 'short', top: '#e8b23a', collar: 'shirt', bg: ['#1d4f5c', '#2f7380', '#e8b23a'], scene: 'waves', beard: true, tilt: 3 },
      { skin: '#dba67f', hair: '#241712', style: 'short', top: ink, bg: [sand, '#d8b37a', cherry], scene: 'arch', beard: true, tilt: -3 },
    ],
  },
  {
    name: 'Zeynep', age: 25, gender: 'woman', intent: 'serious', district: 'uskudar',
    bio: 'Çocuk kitapları çiziyorum. Kuzguncuk’ta bir sokağı tek tek kapılarıyla çizme projem var.',
    interests: ['Resim', 'Kitap', 'Fotoğraf', 'Kahve', 'Seyahat'],
    prompts: [{ id: 'spot', answer: 'Fethi Paşa Korusu’nun en üst bankı.' }, { id: 'secret', answer: 'Tek nefeste altı tekerleme.' }],
    looks: [
      { skin: '#f0c8a8', hair: '#d98aa0', style: 'scarf', top: plum, bg: [pist, '#a4c25a', '#fff7e2'], scene: 'arch', tilt: 3 },
      { skin: '#f0c8a8', hair: '#3f7f8c', style: 'scarf', top: sand, bg: [blush, '#eaa9b8', '#fff'], scene: 'tiles', tilt: -3 },
    ],
  },
  {
    name: 'Mert', age: 31, gender: 'man', intent: 'open', district: 'cihangir',
    bio: 'Belgesel kurgucusu. Sabahları koşar, geceleri render beklerim.',
    interests: ['Sinema', 'Koşu', 'Kahve', 'Podcast', 'Köpekler'],
    prompts: [{ id: 'table', answer: 'En son hangi filmden yarıda çıktın?' }, { id: 'sunday', answer: 'Erken koşu, uzun simit kuyruğu, daha uzun film.' }],
    looks: [
      { skin: '#c98e66', hair: '#1c1210', style: 'curly', top: '#d95b2b', bg: [sky, '#7fb0cd', '#fff3d6'], scene: 'sun', glasses: true, tilt: -3 },
      { skin: '#c98e66', hair: '#1c1210', style: 'curly', top: pist, collar: 'shirt', bg: [plum, '#8c3a60', blush], scene: 'plants', glasses: true, tilt: 4 },
    ],
  },
  {
    name: 'Elif', age: 28, gender: 'woman', intent: 'casual', district: 'karakoy',
    bio: 'Pastacıyım, yani sabah beşte uyanığım. Akşam planı teklif ederken bunu hesaba kat.',
    interests: ['Yemek yapmak', 'Dans', 'Bisiklet', 'Seyahat', 'Dizi'],
    prompts: [{ id: 'green', answer: 'Son dilimi bana bırakıyorsan.' }, { id: 'secret', answer: 'Kokudan un markası bilirim.' }],
    looks: [
      { skin: '#e3ad84', hair: '#171013', style: 'bob', top: '#f3f0ea', collar: 'shirt', bg: ['#e8794f', '#f0a079', sand], scene: 'tiles', earrings: cherry, tilt: 4 },
      { skin: '#e3ad84', hair: '#171013', style: 'bob', top: cherry, bg: [teal, '#2f8a84', pist], scene: 'plants', earrings: sand, tilt: -2 },
    ],
  },
  {
    name: 'Ozan', age: 26, gender: 'man', intent: 'friends', district: 'kadikoy',
    bio: 'Oyun tasarımcısı. Masa oyunu getirip kuralları anlatırken yorulan kişi benim.',
    interests: ['Oyun', 'Tavla', 'Bisiklet', 'Kediler', 'Teknoloji'],
    prompts: [{ id: 'talk', answer: 'Tavlada zar mı, ustalık mı.' }, { id: 'spot', answer: 'Yeldeğirmeni’nde duvar resimlerinin arası.' }],
    looks: [
      { skin: '#f1cdb0', hair: '#8a4a22', style: 'fade', top: '#3158a6', bg: ['#f2d06b', '#e6b93c', '#fff6d8'], scene: 'waves', glasses: true, tilt: 2 },
      { skin: '#f1cdb0', hair: '#8a4a22', style: 'fade', top: teal, bg: [blush, '#e79bb0', '#fff'], scene: 'window', glasses: true, tilt: -4 },
    ],
  },
  {
    name: 'İpek', age: 30, gender: 'woman', intent: 'open', district: 'nisantasi',
    bio: 'Çevirmenim. Üç dilde kavga edebilir, tek dilde özür dilerim.',
    interests: ['Kitap', 'Tiyatro', 'Yoga', 'Meyhane', 'Sinema'],
    prompts: [{ id: 'talk', answer: 'Çevrilemeyen kelimeler. “Gönül” mesela.' }, { id: 'table', answer: 'Hangi kelimeyi yanlış biliyordun yıllarca?' }],
    looks: [
      { skin: '#d79c72', hair: '#3a1a12', style: 'long', top: pist, bg: [cherry, '#8e0d31', blush], scene: 'arch', earrings: '#e8b23a', tilt: -3 },
      { skin: '#d79c72', hair: '#3a1a12', style: 'long', top: '#3158a6', collar: 'turtle', bg: [sand, '#d8b37a', '#fff'], scene: 'sun', glasses: true, tilt: 3 },
    ],
  },
  {
    name: 'Baran', age: 33, gender: 'man', intent: 'serious', district: 'balat',
    bio: 'Ahşap atölyem var. Yaptığım sandalyeye oturmadan kimseyle ciddi konuşmam.',
    interests: ['Kamp', 'Müzik yapmak', 'Yemek yapmak', 'Köpekler', 'Yürüyüş'],
    prompts: [{ id: 'sunday', answer: 'Fener’de kahvaltı, atölyede radyo.' }, { id: 'secret', answer: 'Annemden iyi mantı kapatırım, ona söylemeyin.' }],
    looks: [
      { skin: '#b97f59', hair: '#120c0c', style: 'fade', top: plum, collar: 'shirt', bg: ['#8fb7a3', '#5f9580', '#f3e3bd'], scene: 'plants', beard: true, tilt: -2 },
      { skin: '#b97f59', hair: '#120c0c', style: 'fade', top: '#e8794f', bg: [ink, '#57203a', '#e8b23a'], scene: 'sun', beard: true, tilt: 3 },
    ],
  },
  {
    name: 'Selin', age: 24, gender: 'woman', intent: 'friends', district: 'sisli',
    bio: 'Tıp öğrencisiyim. Uyku düzenim yok ama sohbetim var.',
    interests: ['Podcast', 'Dizi', 'Koşu', 'Konser', 'Gönüllülük'],
    prompts: [{ id: 'green', answer: 'Sesli mesajı iki dakikayı geçmiyorsa.' }, { id: 'song', answer: 'Manuş Baba’dan ne çıkarsa.' }],
    looks: [
      { skin: '#a86f4c', hair: '#150d10', style: 'curly', top: '#f3f0ea', bg: ['#f2b8a0', '#e88f6c', cherry], scene: 'waves', earrings: '#e8b23a', tilt: 3 },
      { skin: '#a86f4c', hair: '#150d10', style: 'curly', top: '#3158a6', bg: [pist, '#a4c25a', '#fff'], scene: 'tiles', earrings: cherry, tilt: -4 },
    ],
  },
  {
    name: 'Deniz', age: 28, gender: 'nonbinary', intent: 'open', district: 'kuzguncuk',
    bio: 'Podcast yapıyorum, konusu şehirdeki sesler. Martılar başrolde.',
    interests: ['Podcast', 'Fotoğraf', 'Yürüyüş', 'Plak', 'Tiyatro'],
    prompts: [{ id: 'talk', answer: 'Çocukluğunun sokağı nasıl bir ses çıkarırdı.' }, { id: 'spot', answer: 'Kuzguncuk bostanı, akşamüstü.' }],
    looks: [
      { skin: '#ecc3a0', hair: '#2f6f8f', style: 'short', top: '#e8b23a', collar: 'turtle', bg: [plum, '#8c3a60', pist], scene: 'window', earrings: pist, tilt: -3 },
      { skin: '#ecc3a0', hair: '#2f6f8f', style: 'short', top: cherry, bg: [sky, '#7fb0cd', '#fff'], scene: 'waves', glasses: true, tilt: 3 },
    ],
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
