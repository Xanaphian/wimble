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
  { id: 'fake', label: 'Sahte profil' },
  { id: 'harassment', label: 'Taciz veya hakaret' },
  { id: 'nudity', label: 'Cinsel içerik' },
  { id: 'underage', label: '18 yaşından küçük' },
  { id: 'spam', label: 'Spam veya dolandırıcılık' },
  { id: 'other', label: 'Başka bir neden' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['id'];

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
};
export type Candidate = PublicProfile & {
  distanceKm: number;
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
};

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
};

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
};
export type JoinResult = { status: 'in' | 'pending' };
export type VoiceGrant = { url: string; token: string };

/** Sunucudan istemciye canlı bağlantı üzerinden giden olaylar. */
export type ServerEvent =
  | { type: 'ready' }
  | { type: 'match'; match: MatchSummary }
  | { type: 'unmatch'; matchId: string }
  | { type: 'message'; message: Message }
  | { type: 'read'; matchId: string; upTo: number }
  | { type: 'room'; roomId: string }
  | { type: 'room_message'; message: RoomMessage }
  | { type: 'room_accepted'; roomId: string; title: string }
  | { type: 'room_left'; roomId: string; reason: 'removed' | 'closed' | 'denied' | 'left' };
