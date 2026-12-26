import type { Gender, RoomTopic } from '@wimble/shared';
import { DEFAULTS, dot, featuresOf, nearness, sigmoid, type Mind } from './taste.ts';

/** Bir oda konusunun hangi ilgi alanlarına yakın durduğu. */
export const TOPIC_INTERESTS: Record<RoomTopic, readonly string[]> = {
  sohbet: ['Kahve', 'Yürüyüş', 'Kediler', 'Köpekler', 'Podcast'],
  muzik: ['Konser', 'Müzik yapmak', 'Plak', 'Dans'],
  film: ['Sinema', 'Dizi', 'Tiyatro'],
  iliski: ['Kahve', 'Podcast', 'Kitap'],
  gece: ['Plak', 'Dizi', 'Podcast', 'Kitap'],
  oyun: ['Oyun', 'Tavla', 'Teknoloji'],
  yemek: ['Yemek yapmak', 'Meyhane', 'Kahve'],
  gezi: ['Seyahat', 'Kamp', 'Bisiklet', 'Fotoğraf', 'Yürüyüş'],
};

export type Seeker = Mind & { gender: Gender; interestedIn: readonly Gender[]; minAge: number; maxAge: number };
/** Masada oturan biri. */
export type Sitter = Seeker & { km: number; met: boolean };
export type RoomView = {
  id: string; ownerId: string; topic: RoomTopic; capacity: number; km: number;
  minutesLeft: number; minutesOld: number; people: Sitter[];
};

const wants = (a: Seeker, b: Seeker) => a.interestedIn.includes(b.gender) && b.age >= a.minAge && b.age <= a.maxAge;

/**
 * Oda sırası: konu sana uyuyor mu, masada anlaşabileceğin biri var mı, sohbet canlı mı, oturacak yer var mı.
 * Kendi odan ve oturduğun oda hep üsttedir. Seni gizlice beğenen birinin masada olması sırayı değiştirmez.
 *
 * `visits`: son iki ayda her konudan kaç odaya oturduğun. `hour`: saat, İstanbul.
 */
export function rankRooms<T extends RoomView>(me: Seeker, rooms: T[], at: { visits: Partial<Record<RoomTopic, number>>; hour: number; rare?: readonly number[] | null; common?: readonly number[] | null }): T[] {
  const shared = at.common ?? DEFAULTS;
  const mine = me.weights ?? shared;
  const visits = Object.values(at.visits).reduce((a, b) => a + b, 0);
  const score = (room: T): number => {
    const others = room.people.filter((p) => p.id !== me.id);
    if (room.ownerId === me.id || others.length < room.people.length) return 100;
    const list = TOPIC_INTERESTS[room.topic];
    const interest = Math.min(1, list.filter((i) => me.interests.includes(i)).length / 2);
    // Birkaç ziyaretten sonra gerçekten oturduğun konular, profildeki ilgi alanlarından daha çok şey söyler.
    const habit = ((at.visits[room.topic] ?? 0) + interest * 3) / (visits + 3);
    const night = room.topic === 'gece' && (at.hour >= 23 || at.hour < 5) ? 0.4 : 0;

    const sparks = others.filter((p) => wants(me, p) && wants(p, me)).map((p) => {
      const spot = { km: p.km, met: p.met, rare: at.rare };
      return Math.sqrt(sigmoid(dot(mine, featuresOf(me, p, spot))) * sigmoid(dot(p.weights ?? shared, featuresOf(p, me, spot))));
    }).sort((a, b) => b - a).slice(0, 3);
    // Uyumlu biri yoksa oda yine çıkar, yalnızca biraz geride kalır.
    const company = sparks.reduce((sum, s) => sum + s, 0) / 3;

    // Bir sandalye her zaman oda sahibine ayrılır.
    const free = room.capacity - 1 - others.filter((p) => p.id !== room.ownerId).length;
    const life = others.length === 0 ? 0.1 : others.length === 1 ? 0.5 : 0.9;
    const opening = room.minutesOld < 20 ? 0.25 : 0;
    return habit + night + 1.1 * company + life + opening + 0.6 * nearness(room.km)
      - (free <= 0 ? 1.6 : 0) - (room.minutesLeft < 20 ? 0.6 : 0);
  };
  return rooms.map((room) => ({ room, score: score(room) })).sort((a, b) => b.score - a.score || a.room.km - b.room.km).map((r) => r.room);
}
