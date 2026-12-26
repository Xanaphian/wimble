// İstemci ve sunucunun ortak dili: sabit listeler, kurallar ve API tipleri.
import { COUNTIES } from './counties.ts';

/** Oda kuralları. Ürün kararı değişirse yalnızca burası değişir. */
export const ROOM_RULES = {
  /** Oda sahibi dahil en fazla kişi. */
  maxCapacity: 8,
  minCapacity: 3,
  /** Oda açıldıktan bu kadar saat sonra kapanır. */
  lifetimeHours: 24,
  /** Uygulaması kapanan kişi bu süre sonunda masadan kalkmış sayılır. */
  disconnectGraceSeconds: 60,
} as const;

/** Seni beğenenleri açma hakkı. Beğeni ve süper beğeni aynı haktan düşer. */
export const REVEAL = {
  /** Bu kadar saatte bir hak kazanılır. */
  everyHours: 6,
  /** En fazla bu kadar hak birikir. */
  max: 2,
} as const;

/** Eşleşen iki kişinin sesli masası. */
export const PAIR_TABLE = {
  minutes: 10,
  /** Karşı taraf bu sürede gelmezse masa kapanır. */
  waitMinutes: 10,
  /** İkisi de devam etmek isterse. */
  extendedMinutes: 120,
  perDay: 5,
} as const;

/** Keşfet kuralları. Sıralamanın kendisi packages/rank içindedir. */
export const DECK = {
  size: 20,
  /** Geçilen kişi bu kadar gün sonra, yeni kimse kalmadıysa bir kez daha çıkabilir. */
  retryDays: 30,
  /** Günün eşleşmesi bu saatte yenilenir (İstanbul). */
  dayStartsAt: 4,
} as const;

/** Biten sohbet bu kadar gün daha şikâyet edilebilir, sonra silinir. */
export const EVIDENCE_DAYS = 30;

/** Tek seferlik paketler. Hiçbiri kendiliğinden yenilenmez. Fiyatlar henüz belli değil. */
export const PLUS_PACKS = [
  { id: 'week', label: '1 hafta', days: 7 },
  { id: 'month', label: '1 ay', days: 30 },
  { id: 'season', label: '3 ay', days: 90 },
] as const;
export type PlusPackId = (typeof PLUS_PACKS)[number]['id'];

export const LIMITS = {
  minAge: 18,
  maxAge: 99,
  maxPhotos: 6,
  maxPrompts: 3,
  maxInterests: 8,
  bio: 300,
  promptAnswer: 160,
  message: 1000,
  roomTitle: 60,
  superLikesPerDay: 3,
  appeal: 600,
  codesPerDay: 3,
  introMinSeconds: 3,
  introMaxSeconds: 20,
} as const;

export const GENDERS = [
  { id: 'woman', label: 'Kadın', plural: 'Kadınlar' },
  { id: 'man', label: 'Erkek', plural: 'Erkekler' },
  { id: 'nonbinary', label: 'Non-binary', plural: 'Non-binary kişiler' },
] as const;
export type Gender = (typeof GENDERS)[number]['id'];

export const INTENTS = [
  { id: 'serious', label: 'Ciddi ilişki' },
  { id: 'open', label: 'Akışına bırakıyorum' },
  { id: 'casual', label: 'Rahat bir şeyler' },
  { id: 'friends', label: 'Önce arkadaşlık' },
] as const;
export type Intent = (typeof INTENTS)[number]['id'];

export const INTERESTS = [
  'Kahve', 'Konser', 'Sinema', 'Yürüyüş', 'Yemek yapmak', 'Kitap', 'Fotoğraf', 'Yoga',
  'Koşu', 'Bisiklet', 'Oyun', 'Tiyatro', 'Seyahat', 'Kamp', 'Dans', 'Müzik yapmak',
  'Resim', 'Futbol', 'Yüzme', 'Kediler', 'Köpekler', 'Podcast', 'Plak', 'Meyhane',
  'Dizi', 'Teknoloji', 'Gönüllülük', 'Tavla',
] as const;

export const PROMPTS = [
  { id: 'sunday', label: 'Mükemmel bir pazar günüm' },
  { id: 'talk', label: 'Saatlerce konuşabileceğim konu' },
  { id: 'green', label: 'Beni hemen kazanırsın, eğer' },
  { id: 'song', label: 'Bu aralar dilimden düşmeyen şarkı' },
  { id: 'secret', label: 'Kimsenin beklemediği yeteneğim' },
  { id: 'table', label: 'Aynı masada otursak ilk soracağım şey' },
  { id: 'spot', label: 'Şehirdeki en sevdiğim köşe' },
] as const;
export type PromptId = (typeof PROMPTS)[number]['id'];

export const ROOM_TOPICS = [
  { id: 'sohbet', label: 'Havadan sudan' },
  { id: 'muzik', label: 'Müzik' },
  { id: 'film', label: 'Film ve dizi' },
  { id: 'iliski', label: 'İlişkiler' },
  { id: 'gece', label: 'Uyku tutmayanlar' },
  { id: 'oyun', label: 'Oyun' },
  { id: 'yemek', label: 'Yemek' },
  { id: 'gezi', label: 'Gezi' },
] as const;
export type RoomTopic = (typeof ROOM_TOPICS)[number]['id'];

const ISTANBUL = [
  { id: 'kadikoy', label: 'Kadıköy', lat: 40.9903, lng: 29.0275 },
  { id: 'moda', label: 'Moda', lat: 40.9795, lng: 29.0256 },
  { id: 'besiktas', label: 'Beşiktaş', lat: 41.043, lng: 29.0094 },
  { id: 'cihangir', label: 'Cihangir', lat: 41.0315, lng: 28.983 },
  { id: 'karakoy', label: 'Karaköy', lat: 41.0226, lng: 28.9772 },
  { id: 'sisli', label: 'Şişli', lat: 41.0602, lng: 28.9877 },
  { id: 'nisantasi', label: 'Nişantaşı', lat: 41.0479, lng: 28.9939 },
  { id: 'uskudar', label: 'Üsküdar', lat: 41.0255, lng: 29.0155 },
  { id: 'kuzguncuk', label: 'Kuzguncuk', lat: 41.0362, lng: 29.0299 },
  { id: 'balat', label: 'Balat', lat: 41.0294, lng: 28.9482 },
  { id: 'fatih', label: 'Fatih', lat: 41.0186, lng: 28.9497 },
  { id: 'bakirkoy', label: 'Bakırköy', lat: 40.9801, lng: 28.8772 },
  { id: 'atasehir', label: 'Ataşehir', lat: 40.9923, lng: 29.1244 },
  { id: 'maltepe', label: 'Maltepe', lat: 40.9357, lng: 29.1551 },
  { id: 'sariyer', label: 'Sarıyer', lat: 41.1663, lng: 29.0503 },
  { id: 'kartal', label: 'Kartal', lat: 40.8886, lng: 29.1856 },
  // Geri kalan ilçeler, alfabetik. Merkezleri Overture Maps'ten (OpenStreetMap).
  { id: 'adalar', label: 'Adalar', lat: 40.8742, lng: 29.1293 },
  { id: 'arnavutkoy', label: 'Arnavutköy', lat: 41.1845, lng: 28.7412 },
  { id: 'avcilar', label: 'Avcılar', lat: 40.9799, lng: 28.7217 },
  { id: 'bagcilar', label: 'Bağcılar', lat: 41.0345, lng: 28.8568 },
  { id: 'bahcelievler', label: 'Bahçelievler', lat: 41.003, lng: 28.8658 },
  { id: 'basaksehir', label: 'Başakşehir', lat: 41.1076, lng: 28.7951 },
  { id: 'bayrampasa', label: 'Bayrampaşa', lat: 41.0346, lng: 28.9118 },
  { id: 'beykoz', label: 'Beykoz', lat: 41.1343, lng: 29.092 },
  { id: 'beylikduzu', label: 'Beylikdüzü', lat: 41.0038, lng: 28.6373 },
  { id: 'beyoglu', label: 'Beyoğlu', lat: 41.0284, lng: 28.9737 },
  { id: 'buyukcekmece', label: 'Büyükçekmece', lat: 41.0217, lng: 28.5798 },
  { id: 'catalca', label: 'Çatalca', lat: 41.1437, lng: 28.4605 },
  { id: 'cekmekoy', label: 'Çekmeköy', lat: 41.0352, lng: 29.1739 },
  { id: 'esenler', label: 'Esenler', lat: 41.0376, lng: 28.8825 },
  { id: 'esenyurt', label: 'Esenyurt', lat: 41.0343, lng: 28.6801 },
  { id: 'eyupsultan', label: 'Eyüpsultan', lat: 41.0478, lng: 28.9327 },
  { id: 'gaziosmanpasa', label: 'Gaziosmanpaşa', lat: 41.0578, lng: 28.9122 },
  { id: 'gungoren', label: 'Güngören', lat: 41.0253, lng: 28.8726 },
  { id: 'kagithane', label: 'Kâğıthane', lat: 41.0812, lng: 28.973 },
  { id: 'kucukcekmece', label: 'Küçükçekmece', lat: 40.9919, lng: 28.7712 },
  { id: 'pendik', label: 'Pendik', lat: 40.8769, lng: 29.235 },
  { id: 'sancaktepe', label: 'Sancaktepe', lat: 40.9905, lng: 29.2289 },
  { id: 'silivri', label: 'Silivri', lat: 41.0742, lng: 28.2482 },
  { id: 'sultanbeyli', label: 'Sultanbeyli', lat: 40.967, lng: 29.2671 },
  { id: 'sultangazi', label: 'Sultangazi', lat: 41.1043, lng: 28.8614 },
  { id: 'sile', label: 'Şile', lat: 41.1744, lng: 29.6125 },
  { id: 'tuzla', label: 'Tuzla', lat: 40.8162, lng: 29.3034 },
  { id: 'umraniye', label: 'Ümraniye', lat: 41.0256, lng: 29.0963 },
  { id: 'zeytinburnu', label: 'Zeytinburnu', lat: 40.9899, lng: 28.9037 },
] as const;
const CITIES = [
  { id: 'adana', label: 'Adana', lat: 37.0, lng: 35.3213 },
  { id: 'adiyaman', label: 'Adıyaman', lat: 37.7648, lng: 38.2786 },
  { id: 'afyon', label: 'Afyonkarahisar', lat: 38.7638, lng: 30.5403 },
  { id: 'agri', label: 'Ağrı', lat: 39.7191, lng: 43.0503 },
  { id: 'aksaray', label: 'Aksaray', lat: 38.3687, lng: 34.037 },
  { id: 'amasya', label: 'Amasya', lat: 40.6499, lng: 35.8353 },
  { id: 'ankara', label: 'Ankara', lat: 39.9208, lng: 32.8541 },
  { id: 'antalya', label: 'Antalya', lat: 36.8969, lng: 30.7133 },
  { id: 'ardahan', label: 'Ardahan', lat: 41.1105, lng: 42.7022 },
  { id: 'artvin', label: 'Artvin', lat: 41.1828, lng: 41.8183 },
  { id: 'aydin', label: 'Aydın', lat: 37.856, lng: 27.8416 },
  { id: 'balikesir', label: 'Balıkesir', lat: 39.6484, lng: 27.8826 },
  { id: 'bartin', label: 'Bartın', lat: 41.6344, lng: 32.3375 },
  { id: 'batman', label: 'Batman', lat: 37.8812, lng: 41.1351 },
  { id: 'bayburt', label: 'Bayburt', lat: 40.2552, lng: 40.2249 },
  { id: 'bilecik', label: 'Bilecik', lat: 40.1501, lng: 29.9831 },
  { id: 'bingol', label: 'Bingöl', lat: 38.8854, lng: 40.498 },
  { id: 'bitlis', label: 'Bitlis', lat: 38.4006, lng: 42.1095 },
  { id: 'bolu', label: 'Bolu', lat: 40.7395, lng: 31.6116 },
  { id: 'burdur', label: 'Burdur', lat: 37.7203, lng: 30.2908 },
  { id: 'bursa', label: 'Bursa', lat: 40.1885, lng: 29.061 },
  { id: 'canakkale', label: 'Çanakkale', lat: 40.1553, lng: 26.4142 },
  { id: 'cankiri', label: 'Çankırı', lat: 40.6013, lng: 33.6134 },
  { id: 'corum', label: 'Çorum', lat: 40.5506, lng: 34.9556 },
  { id: 'denizli', label: 'Denizli', lat: 37.7765, lng: 29.0864 },
  { id: 'diyarbakir', label: 'Diyarbakır', lat: 37.9144, lng: 40.2306 },
  { id: 'duzce', label: 'Düzce', lat: 40.8438, lng: 31.1565 },
  { id: 'edirne', label: 'Edirne', lat: 41.6771, lng: 26.5557 },
  { id: 'elazig', label: 'Elazığ', lat: 38.681, lng: 39.2264 },
  { id: 'erzincan', label: 'Erzincan', lat: 39.75, lng: 39.5 },
  { id: 'erzurum', label: 'Erzurum', lat: 39.9043, lng: 41.2679 },
  { id: 'eskisehir', label: 'Eskişehir', lat: 39.7767, lng: 30.5206 },
  { id: 'gaziantep', label: 'Gaziantep', lat: 37.0662, lng: 37.3833 },
  { id: 'giresun', label: 'Giresun', lat: 40.9128, lng: 38.3895 },
  { id: 'gumushane', label: 'Gümüşhane', lat: 40.4386, lng: 39.5086 },
  { id: 'hakkari', label: 'Hakkâri', lat: 37.5744, lng: 43.7408 },
  { id: 'hatay', label: 'Hatay', lat: 36.2021, lng: 36.16 },
  { id: 'igdir', label: 'Iğdır', lat: 39.9237, lng: 44.045 },
  { id: 'isparta', label: 'Isparta', lat: 37.7648, lng: 30.5566 },
  { id: 'izmir', label: 'İzmir', lat: 38.4237, lng: 27.1428 },
  { id: 'kahramanmaras', label: 'Kahramanmaraş', lat: 37.5753, lng: 36.9228 },
  { id: 'karabuk', label: 'Karabük', lat: 41.2061, lng: 32.6204 },
  { id: 'karaman', label: 'Karaman', lat: 37.1759, lng: 33.2287 },
  { id: 'kars', label: 'Kars', lat: 40.6013, lng: 43.0975 },
  { id: 'kastamonu', label: 'Kastamonu', lat: 41.3887, lng: 33.7827 },
  { id: 'kayseri', label: 'Kayseri', lat: 38.7205, lng: 35.4826 },
  { id: 'kilis', label: 'Kilis', lat: 36.7184, lng: 37.1212 },
  { id: 'kirikkale', label: 'Kırıkkale', lat: 39.8468, lng: 33.5153 },
  { id: 'kirklareli', label: 'Kırklareli', lat: 41.7351, lng: 27.2252 },
  { id: 'kirsehir', label: 'Kırşehir', lat: 39.1425, lng: 34.1709 },
  { id: 'kocaeli', label: 'Kocaeli', lat: 40.7654, lng: 29.9408 },
  { id: 'konya', label: 'Konya', lat: 37.8746, lng: 32.4932 },
  { id: 'kutahya', label: 'Kütahya', lat: 39.42, lng: 29.9857 },
  { id: 'malatya', label: 'Malatya', lat: 38.3552, lng: 38.3095 },
  { id: 'manisa', label: 'Manisa', lat: 38.6191, lng: 27.4289 },
  { id: 'mardin', label: 'Mardin', lat: 37.3122, lng: 40.7351 },
  { id: 'mersin', label: 'Mersin', lat: 36.8121, lng: 34.6415 },
  { id: 'mugla', label: 'Muğla', lat: 37.2153, lng: 28.3636 },
  { id: 'mus', label: 'Muş', lat: 38.7346, lng: 41.491 },
  { id: 'nevsehir', label: 'Nevşehir', lat: 38.6244, lng: 34.7239 },
  { id: 'nigde', label: 'Niğde', lat: 37.9698, lng: 34.6766 },
  { id: 'ordu', label: 'Ordu', lat: 40.9862, lng: 37.8797 },
  { id: 'osmaniye', label: 'Osmaniye', lat: 37.0746, lng: 36.2464 },
  { id: 'rize', label: 'Rize', lat: 41.0255, lng: 40.5177 },
  { id: 'sakarya', label: 'Sakarya', lat: 40.7731, lng: 30.3948 },
  { id: 'samsun', label: 'Samsun', lat: 41.2867, lng: 36.33 },
  { id: 'sanliurfa', label: 'Şanlıurfa', lat: 37.1674, lng: 38.7955 },
  { id: 'siirt', label: 'Siirt', lat: 37.9333, lng: 41.95 },
  { id: 'sinop', label: 'Sinop', lat: 42.0264, lng: 35.1551 },
  { id: 'sirnak', label: 'Şırnak', lat: 37.5164, lng: 42.4611 },
  { id: 'sivas', label: 'Sivas', lat: 39.7477, lng: 37.0179 },
  { id: 'tekirdag', label: 'Tekirdağ', lat: 40.978, lng: 27.511 },
  { id: 'tokat', label: 'Tokat', lat: 40.3167, lng: 36.55 },
  { id: 'trabzon', label: 'Trabzon', lat: 41.0027, lng: 39.7168 },
  { id: 'tunceli', label: 'Tunceli', lat: 39.1062, lng: 39.5483 },
  { id: 'usak', label: 'Uşak', lat: 38.6823, lng: 29.4082 },
  { id: 'van', label: 'Van', lat: 38.5012, lng: 43.373 },
  { id: 'yalova', label: 'Yalova', lat: 40.6549, lng: 29.2842 },
  { id: 'yozgat', label: 'Yozgat', lat: 39.8181, lng: 34.8147 },
  { id: 'zonguldak', label: 'Zonguldak', lat: 41.4564, lng: 31.7987 },
] as const;
/**
 * Konum yalnızca semt, ilçe ya da şehir düzeyinde tutulur. Koordinatlar oranın merkezidir,
 * kişinin kendi konumu hiçbir zaman alınmaz.
 */
export const DISTRICTS = [...ISTANBUL, ...CITIES, ...COUNTIES] as const;
/** İki yerin merkezleri arasındaki uzaklık, kilometre. */
export function kmBetween(a: DistrictId, b: DistrictId) {
  const [x, y] = [DISTRICTS.find((d) => d.id === a)!, DISTRICTS.find((d) => d.id === b)!];
  const rad = Math.PI / 180;
  const h = Math.sin(((x.lat - y.lat) * rad) / 2) ** 2 + Math.cos(x.lat * rad) * Math.cos(y.lat * rad) * Math.sin(((x.lng - y.lng) * rad) / 2) ** 2;
  return Math.round(12_742 * Math.asin(Math.sqrt(h)));
}
export const inIstanbul = (id: DistrictId) => ISTANBUL.some((d) => d.id === id);
/** İstanbul'da önce bunlar gösterilir, ötekiler istenince ya da aranınca çıkar. */
export const ISTANBUL_FIRST = 16;
/** Yerin bağlı olduğu şehir: ilçede ili, ilde kendisi, İstanbul semtlerinde null. */
export const cityOf = (id: DistrictId) => CITIES.find((c) => c.id === id.split('-')[0]) ?? null;
/** Şehrin seçilebilen ilçeleri, merkeze yakından uzağa. Küçük şehirlerde boştur. */
export const countiesOf = (city: DistrictId) => COUNTIES.filter((d) => d.id.startsWith(`${city}-`));
/** "Çankaya, Ankara". Aynı adlı ilçeler var ve herkes hepsini bilmez; 60 kilometreden yakındakine şehri yazılmaz. */
export function placeName(id: DistrictId, km = Infinity): string {
  const [label, city] = [labelOf(DISTRICTS, id), cityOf(id)];
  return city && city.id !== id && km > 60 ? `${label}, ${city.label}` : label;
}

/** Uzaklık filtresinin durakları. Sonuncusu sınırsızdır: dünyadaki en uzak iki noktanın arasından büyüktür. */
export const ANYWHERE = 20_100;
export const DISTANCES = [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 750, 1000, ANYWHERE] as const;
export type DistrictId = (typeof DISTRICTS)[number]['id'];

/** Bir fotoğrafın neden kaldırıldığı. Metni fotoğrafın sahibi okur. */
export const PHOTO_RULES = [
  { id: 'nudity', label: 'Çıplaklık ya da cinsel içerik var' },
  { id: 'violence', label: 'Şiddet ya da nefret içeriyor' },
  { id: 'child', label: 'Fotoğrafta bir çocuk var' },
  { id: 'someone_else', label: 'Başka birine ait görünüyor' },
  { id: 'contact', label: 'Telefon, kullanıcı adı ya da reklam var' },
] as const;
export type PhotoRuleId = (typeof PHOTO_RULES)[number]['id'];
/** Kaldırılan fotoğrafı sahibi bu kadar gün daha görür, sonra silinir. */
export const REJECTED_PHOTO_DAYS = 7;

export const REPORT_REASONS = [
  { id: 'fake', label: 'Sahte profil ya da çalıntı fotoğraf' },
  { id: 'harassment', label: 'Taciz veya hakaret' },
  { id: 'nudity', label: 'Cinsel içerik' },
  { id: 'underage', label: '18 yaşından küçük' },
  { id: 'spam', label: 'Spam veya dolandırıcılık' },
  { id: 'other', label: 'Başka bir neden' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['id'];

/** Hesap kapatılınca kişiye gösterilen kural. */
export const RULES: Record<ReportReason, { title: string; text: string }> = {
  fake: { title: 'Başkası gibi görünmek', text: 'Profilindeki fotoğrafların ya da bilgilerin sana ait olmadığına karar verdik.' },
  harassment: { title: 'Taciz veya hakaret', text: 'Birine gönderdiğin mesajların ya da masadaki sözlerinin taciz veya hakaret içerdiğine karar verdik.' },
  nudity: { title: 'Cinsel içerik', text: 'Profilinde ya da mesajlarında izin vermediğimiz cinsel içerik olduğuna karar verdik.' },
  underage: { title: '18 yaş sınırı', text: '18 yaşından küçük olduğunu düşünüyoruz. Wimble yalnızca yetişkinler içindir.' },
  spam: { title: 'Dolandırıcılık veya spam', text: 'Para istediğine, reklam yaptığına ya da insanları kandırmaya çalıştığına karar verdik.' },
  other: { title: 'Topluluk kuralları', text: 'Davranışının Wimble kurallarına uymadığına karar verdik.' },
};

/** Tek dokunuşla gönderilen veda. Mesaj gider, sohbet iki taraf için de kapanır. */
export const FAREWELLS = [
  { id: 'thanks', label: 'Seninle konuşmak güzeldi ama aramızda o uyumu bulamadım. Her şey gönlünce olsun.' },
  { id: 'time', label: 'Şu an kimseye hak ettiği zamanı ayıramıyorum, seni bekletmek istemem. Kendine iyi bak.' },
  { id: 'met', label: 'Biriyle görüşmeye başladım, bilmeni istedim. Tanıştığımıza sevindim.' },
] as const;
export type FarewellId = (typeof FAREWELLS)[number]['id'];

/** Selfie doğrulamada istenen hareketler. */
export const POSES = [
  { id: 'peace', label: 'İki parmağını kaldır' },
  { id: 'ear', label: 'Bir elinle kulağına dokun' },
  { id: 'chin', label: 'Elini çenenin altına koy' },
] as const;
export type PoseId = (typeof POSES)[number]['id'];

export const CROWDS = [
  { id: 'all', label: 'Herkes', text: 'Herkes oturabilir.' },
  { id: 'balanced', label: 'Dengeli', text: 'Kadınlar ve erkekler sandalyelerin en fazla yarısını alır.' },
  { id: 'women', label: 'Yalnızca kadınlar', text: 'Selfie onayı olan kadınlar oturur. Oda başkalarının listesinde görünmez.' },
] as const;
export type Crowd = (typeof CROWDS)[number]['id'];

export type Risk = 'iban' | 'money' | 'link' | 'app';
/** Kelime başı ve sonu Türkçe harflerle de doğru bulunsun diye `\b` yerine. */
const word = (pattern: string) => new RegExp(`(?<![\\p{L}\\d])(?:${pattern})`, 'iu');
const RISKS: [Risk, RegExp][] = [
  ['iban', /(?<![\p{L}\d])TR[\s.-]*\d(?:[\s.-]*\d){23}(?!\d)|(?<!\d)\d{4}(?:[\s-]?\d{4}){3}(?!\d)/iu],
  ['money', word('papara|ininal|havale|eft(?!\\p{L})|iban|kripto|bitcoin|btc(?!\\p{L})|usdt|forex')],
  ['money', /(?<!\p{L})(?:para|borç|\d[\d.]*\s?(?:₺|tl|lira|euro|€|\$|dolar))(?!\p{L}{4}).{0,40}(?<!\p{L})(?:gönder|yolla|at(?:ar|ıver|sana|abilir)|ver(?:ir|sene|ebilir)|yatır|lazım|ihtiyac|iste)/iu],
  ['app', word("whats?app|wp(?=\\P{L}|$|den|ye|dan)|telegram|signal(?!\\p{L})|instagram|insta(?!l|n)|snap(?:chat)?(?!\\p{L})|discord|viber")],
  ['app', /(?<!\d)(?:\+?90[\s-]?|0)?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?!\d)/],
  ['link', /https?:\/\/|www\.|(?<![\p{L}\d@])[a-z\d-]{2,}\.(?:com|net|org|co|io|me|ly|link|site|xyz|shop|app|online|info|tr)(?![\p{L}\d])/iu],
];
/** Mesajda para, IBAN, bağlantı ya da başka uygulamaya çağrı var mı? Yalnızca alıcının telefonunda bakılır. */
export const riskOf = (text: string): Risk | null => RISKS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;

export function labelOf(list: readonly { id: string; label: string }[], id: string): string {
  return list.find((item) => item.id === id)?.label ?? id;
}

/** Doğum tarihinden (YYYY-AA-GG) yaş. */
export function ageFrom(birthdate: string, now = new Date()): number {
  const [y, m, d] = birthdate.split('-').map(Number) as [number, number, number];
  const before = now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d);
  return now.getFullYear() - y - (before ? 1 : 0);
}

/** 0532..., 532... ya da +90532... biçimini +905XXXXXXXXX yapar; geçersizse null. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '').replace(/^(0090|90|0)/, '');
  return /^5\d{9}$/.test(digits) ? `+90${digits}` : null;
}

/** Adres, varsa fotoğrafın baskın rengini de taşır: `….h248.jpg`. */
export type Photo = { id: string; url: string };
/** Kendi fotoğrafın. Başkaları yalnızca `ok` olanları görür; `rule` yalnızca kaldırılanda doludur. */
export type MyPhoto = Photo & { status: 'ok' | 'waiting' | 'rejected'; rule: PhotoRuleId | null };
export type PromptAnswer = { id: PromptId; answer: string };

export type VoiceIntro = { url: string; seconds: number };
export type PublicProfile = {
  id: string;
  name: string;
  age: number;
  gender: Gender;
  intent: Intent;
  bio: string;
  prompts: PromptAnswer[];
  interests: string[];
  district: DistrictId;
  photos: Photo[];
  /** Selfie'si bir insan tarafından fotoğraflarıyla karşılaştırıldı. */
  verified: boolean;
  /** Kendi sesiyle kısa tanıtım. Eklemek zorunlu değil. */
  voiceIntro: VoiceIntro | null;
};
/** Keşfet'te bir kişinin neden çıktığı. Gizli beğeniler burada hiçbir zaman yer almaz. */
export type Why =
  | { kind: 'pick' }
  | { kind: 'met'; room: string | null }
  | { kind: 'common'; interests: string[] }
  | { kind: 'intent'; intent: Intent }
  | { kind: 'taste'; interest: string }
  | { kind: 'new' } | { kind: 'again' };

export type Candidate = PublicProfile & {
  distanceKm: number;
  /** Yalnızca Keşfet listesinde dolu gelir. */
  why?: Why[];
  /** Yalnızca bu beğeniyi görmeye hakkın varsa doğru gelir. */
  superLikedYou: boolean;
};

export type Filters = { minAge: number; maxAge: number; maxKm: number; interestedIn: Gender[] };

/** Liste bitince: hangi filtre biraz açılırsa kaç kişi daha çıkar. */
export type Widen = { filters: Filters; what: 'km' | 'age'; people: number };

export type Me = Omit<PublicProfile, 'age' | 'photos'> & {
  /** Kaldırılanlar sonda gelir. */
  photos: MyPhoto[];
  /** Apple ya da Google ile girenlerde boş olabilir. */
  phone: string | null;
  birthdate: string | null;
  filters: Filters;
  onboarded: boolean;
  superLikesLeft: number;
  /** Son 7 günde profilini kaç kişinin gördüğü. */
  shownThisWeek: number;
  /** Ücretli paketin bittiği an. Kendiliğinden yenilenmez. */
  plusUntil: string | null;
  selfie: 'none' | 'waiting' | 'rejected';
  /** Hesap kapatıldıysa dolu gelir. */
  closed: { rule: ReportReason; at: string; appeal: 'none' | 'waiting' | 'rejected' } | null;
};

export type LikeItem = { id: string; kind: 'like' | 'super'; at: string } & (
  | { open: true; person: Candidate }
  /** Kilitliyken yalnızca sunucuda bulanıklaştırılmış, minicik bir resim gelir; ad ve adres gelmez. */
  | { open: false; preview: string | null });
export type Reveals = { left: number; /** Sıradaki hakkın geleceği an; haklar doluysa boş. */ nextAt: string | null };
export type Likes = { plus: boolean; reveals: Reveals; items: LikeItem[] };

export type ProfileInput = {
  name: string;
  birthdate: string;
  gender: Gender;
  intent: Intent;
  bio: string;
  prompts: PromptAnswer[];
  interests: string[];
  district: DistrictId;
  filters: Filters;
};

/** Kişinin ayrı ayrı kapatabildiği telefon bildirimleri. */
export const NOTICE_KINDS = [
  { id: 'message', label: 'Mesajlar', text: 'Eşleştiğin biri yazınca' },
  { id: 'match', label: 'Eşleşmeler', text: 'Biriyle karşılıklı beğenince' },
  { id: 'like', label: 'Beğeniler', text: 'Gündüz, birkaç saatte bir toplu gelir. Kimin beğendiği yazmaz.' },
  { id: 'room', label: 'Masalar', text: 'Seni masaya çağıran, odana oturmak isteyen olunca ya da isteğin kabul edilince' },
] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number]['id'];
export type NoticeSettings = { on: NoticeKind[]; /** Mesajın metni bildirimde görünsün mü. */ showText: boolean };
/** Bildirime dokununca açılacak yer. */
export type NoticeTarget = { to: 'chat'; id: string } | { to: 'room'; id: string; /** Uygulama açıkken de gösterilir: ekranda karşılığı olmayabilir. */ banner?: true } | { to: 'likes' | 'selfie' | 'home' };

export type SwipeKind = 'like' | 'pass' | 'super';
export type SwipeResult = { match: MatchSummary | null; superLikesLeft: number };

export type Message = {
  id: number;
  matchId: string;
  senderId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
};
export type MatchSummary = {
  id: string;
  createdAt: string;
  source: 'swipe' | 'room';
  roomTitle: string | null;
  person: { id: string; name: string; age: number; photo: string | null; district: DistrictId };
  lastMessage: Message | null;
  unread: number;
  /** Karşı taraf vedalaştı; sohbet okunur ama yazılmaz. */
  farewell: boolean;
  /** Açık iki kişilik masa ve orada seni bekleyen var mı. */
  table: { roomId: string; waiting: boolean } | null;
};
export type EndedMatch = { id: string; endedAt: string; person: { id: string; name: string; photo: string | null }; reported: boolean };

export type RoomEntry = 'open' | 'approval';
export type Seat = {
  userId: string;
  name: string;
  age: number;
  photo: string | null;
  isOwner: boolean;
  muted: boolean;
};
export type RoomSummary = {
  id: string;
  title: string;
  topic: RoomTopic;
  district: DistrictId;
  entry: RoomEntry;
  capacity: number;
  closesAt: string;
  ownerId: string;
  distanceKm: number;
  seats: Seat[];
  crowd: Crowd;
  /** Eşleşen iki kişinin masası. Listelerde yalnızca oturanlara gelir. */
  pair: boolean;
  /** Onaylı odada isteğin: yanıt bekliyor ya da kabul edildi. İstemediysen boş. */
  mine: 'pending' | 'approved' | null;
};
export type RoomMessage = {
  id: number;
  roomId: string;
  senderId: string | null;
  senderName: string;
  body: string;
  createdAt: string;
};
export type RoomDetail = RoomSummary & {
  /** Yalnızca oda sahibine dolu gelir. */
  requests: Seat[];
  messages: RoomMessage[];
  /** Bu odadan beğendiğin kişiler. Karşı tarafa gösterilmez. */
  likedIds: string[];
  /** İki kişilik masada: süre başladı mı, devam etmek istedin mi, ikiniz de istediniz mi. */
  talk: { started: boolean; wants: boolean; extended: boolean } | null;
};
export type JoinResult = { status: 'in' | 'pending' };
export type VoiceGrant = { url: string; token: string };

/** Sunucudan istemciye canlı bağlantı üzerinden giden olaylar. */
export type ServerEvent =
  | { type: 'ready' }
  | { type: 'match'; match: MatchSummary }
  | { type: 'unmatch'; matchId: string }
  /** Biri seni beğendi. Kim olduğu bilerek yazılmaz. */
  | { type: 'liked' }
  /** İki kişilik masa açıldı ya da kapandı. */
  | { type: 'pair'; matchId: string; roomId: string | null; from: string | null }
  /** Hesabında bir şey değişti (kapatıldı, açıldı, onaylandı); profil yeniden okunur. */
  | { type: 'me' }
  | { type: 'message'; message: Message }
  | { type: 'read'; matchId: string; upTo: number }
  | { type: 'room'; roomId: string }
  | { type: 'room_message'; message: RoomMessage }
  | { type: 'room_accepted'; roomId: string; title: string }
  | { type: 'room_left'; roomId: string; reason: 'removed' | 'closed' | 'denied' | 'left' };
