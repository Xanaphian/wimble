// İstemci ve sunucunun ortak dili: sabit listeler, kurallar ve API tipleri.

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

/**
 * Konum yalnızca semt düzeyinde tutulur. Koordinatlar semtin merkezidir,
 * kişinin kendi konumu hiçbir zaman alınmaz.
 */
export const DISTRICTS = [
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
] as const;
export type DistrictId = (typeof DISTRICTS)[number]['id'];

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
  { id: 'women', label: 'Yalnızca kadınlar', text: 'Oda diğerlerinin listesinde görünmez.' },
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
export type PromptAnswer = { id: PromptId; answer: string };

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
};
export type Candidate = PublicProfile & {
  distanceKm: number;
  /** Yalnızca bu beğeniyi görmeye hakkın varsa doğru gelir. */
  superLikedYou: boolean;
  /** Sesli tanıtımın süresi. Kaydı ve sunucusu henüz yok, yalnızca önizleme doldurur; boşsa düğme çıkmaz. */
  voiceSeconds?: number;
};

export type Filters = { minAge: number; maxAge: number; maxKm: number; interestedIn: Gender[] };

export type Me = Omit<PublicProfile, 'age'> & {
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
  person: { id: string; name: string; age: number; photo: string | null };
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
