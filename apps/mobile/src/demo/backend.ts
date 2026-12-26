// Sunucusuz önizleme (EXPO_PUBLIC_DEMO=1). Sunucunun davranışını bellekte taklit eder, kişiler uydurmadır.
// Kuralların asıl yeri sunucudur; burada yalnızca ekranların gezilebilmesi için gereken kadarı var.
import { PEOPLE, PREVIEWS, ROOMS } from '@wimble/demo';
import { completeness, DEFAULTS, featuresOf, fit, pairScore, PERSONAL_FREEDOM, rankDeck, rankRooms, type Mind, type Rival, type Sitter } from '@wimble/rank';
import {
  ageFrom, ANYWHERE, DECK, DISTANCES, DISTRICTS, FAREWELLS, GENDERS, LIMITS, PAIR_TABLE, PLUS_PACKS, REVEAL, ROOM_RULES,
  type Candidate, type DistrictId, type EndedMatch, type LikeItem, type Likes, type MatchSummary, type Me, type Message, type MyPhoto, type ProfileInput, type RoomDetail, type RoomMessage, type RoomSummary, type Seat, type ServerEvent, type SwipeResult, type Widen, kmBetween,
} from '@wimble/shared';
import type { VoiceIntro } from '@wimble/shared';
import { ApiError, type NewRoom } from '@/lib/api';
import type { NoticeSettings } from '@wimble/shared';
import { demoPhotos } from './photos';
import { demoIntro } from './speech';

type Handlers = { event: (event: ServerEvent) => void; status: (online: boolean) => void };
type DemoRoom = Omit<RoomDetail, 'mine'> & { approved: boolean; asked?: boolean; removed: string[] };

const now = () => new Date().toISOString();
const soon = (seconds: number, work: () => void) => setTimeout(work, seconds * 1000);
let counter = 1;

const people: Candidate[] = PEOPLE.map((p, i) => ({
  id: `kisi-${i}`, name: p.name, age: p.age, gender: p.gender, intent: p.intent, bio: p.bio, prompts: p.prompts, interests: p.interests, district: p.district,
  photos: demoPhotos(p.photo, p.hue).map((url, n) => ({ id: `foto-${i}-${n}`, url })),
  distanceKm: 0, superLikedYou: false, verified: i % 3 === 0, voiceIntro: demoIntro(i),
}));
/** Seni zaten beğenmiş olanlar: önizlemede eşleşme ekranı görülebilsin diye. */
const likesYou = new Set(['kisi-2', 'kisi-0', 'kisi-3', 'kisi-7', 'kisi-5', 'kisi-8']);
const superLikesYou = new Set(['kisi-2', 'kisi-7']);
/** Kilitli kartları açma: sunucudaki gibi tek bir başlangıç anından hesaplanır. */
const STEP = REVEAL.everyHours * 3_600_000;
let revealFrom = Date.now() - STEP - 47 * 60_000;
const revealed = new Set<string>();
const likedAt = (i: number) => new Date(Date.now() - (i * 5 + 1) * 3_100_000).toISOString();
const replies = ['Ha şöyle, sonunda biri sordu!', 'Bunu yüz yüze anlatmam lazım aslında.', 'Peki sen? Aynı soruyu sana soruyorum.', 'Bir masa açsana, sesli konuşalım.'];

let notices: NoticeSettings = { on: ['message', 'match', 'like', 'room'], showText: false };
let me: Me = {
  id: 'ben', phone: '', name: 'Misafir', birthdate: '1998-04-02', gender: 'woman', intent: 'open', bio: 'Wimble’ı deniyorum.', prompts: [{ id: 'table', answer: 'Bu masaya seni ne getirdi?' }],
  interests: ['Kahve', 'Konser', 'Yürüyüş'], district: 'kadikoy', onboarded: true, superLikesLeft: LIMITS.superLikesPerDay,
  photos: [{ id: 'ben-0', url: demoPhotos('misafir', null)[0]!, status: 'ok', rule: null }],
  filters: { minAge: 18, maxAge: 99, maxKm: 30, interestedIn: ['woman', 'man', 'nonbinary'] },
  voiceIntro: null,
  verified: false, shownThisWeek: 48, plusUntil: null, selfie: 'none', closed: null,
};
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const personOf = (id: string) => {
  const p = people.find((x) => x.id === id)!;
  return { id, name: p.name, age: p.age, photo: p.photos[0]!.url, district: p.district };
};
/** Mesajlar boş açılmasın diye iki eski sohbet: birinde söz sende, birinde karşıda. */
const oldChats: [string, [boolean, string, number][]][] = [
  ['kisi-9', [[true, 'Plak koleksiyonun gerçek mi?', 190], [false, 'Gerçek, 212 tane. Sen ne dinlersin?', 160]]],
  ['kisi-6', [[false, 'Moda’daki yeni kahveciyi denedin mi?', 1500], [true, 'Henüz değil, cumartesi gideceğim', 1440]]],
];
const messages = new Map<string, Message[]>();
let matches: MatchSummary[] = oldChats.map(([person, lines], n) => {
  const id = `eski-${n}`;
  const list = lines.map(([mine, body, minutes]) => ({ id: counter++, matchId: id, senderId: mine ? 'ben' : person, body, createdAt: ago(minutes), readAt: mine ? ago(minutes - 5) : null }));
  messages.set(id, list);
  return { id, createdAt: ago(3000), source: 'swipe', roomTitle: null, person: personOf(person), lastMessage: list.at(-1)!, unread: n === 0 ? 1 : 0, farewell: false, table: null };
});
let swiped: string[] = oldChats.map(([id]) => id);
const superSwiped = new Set<string>();
let ended: EndedMatch[] = [];
const revealsNow = () => {
  const left = Math.min(REVEAL.max, Math.floor((Date.now() - revealFrom) / STEP));
  return { left, nextAt: left >= REVEAL.max ? null : new Date(revealFrom + (left + 1) * STEP).toISOString() };
};
const seesLiker = (id: string) => !!me.plusUntil || revealed.has(id);
const candidate = (id: string): Candidate => {
  const p = people.find((x) => x.id === id)!;
  return { ...p, distanceKm: kmBetween(me.district, p.district), superLikedYou: superLikesYou.has(id) && seesLiker(id) };
};
const likeItem = (id: string, i: number): LikeItem => {
  const base = { id: `begeni-${id}`, kind: superLikesYou.has(id) ? 'super' as const : 'like' as const, at: likedAt(i) };
  return seesLiker(id) ? { ...base, open: true, person: candidate(id) } : { ...base, open: false, preview: PREVIEWS[PEOPLE[Number(id.slice(5))]!.photo]! };
};
const likesNow = (): Likes => {
  // Kilitli kart geçilince hemen kaybolmaz, yoksa kim olduğu anlaşılırdı.
  const items = [...likesYou].filter((id) => (!swiped.includes(id) || (verdicts.get(id) === false && !answered.has(id))) && !hidden.has(id) && !matches.some((m) => m.person.id === id)).map(likeItem);
  return { plus: !!me.plusUntil, reveals: revealsNow(), items: items.sort((a, b) => Number(b.open) - Number(a.open) || Number(b.kind === 'super') - Number(a.kind === 'super')) };
};
const hidden = new Set<string>();
/** Kim olduğunu gördükten sonra geçtiklerin. */
const answered = new Set<string>();

// Keşfet ve oda sırası sunucudaki algoritmanın aynısıdır, yalnızca özetler uydurmadır.
const verdicts = new Map<string, boolean>();
const tablemates = new Map<string, string>();
let pick: string | null | undefined;
const traits = (p: Candidate | Me, age: number) => ({
  id: p.id, age, intent: p.intent, interests: p.interests, verified: p.verified, appeal: 0,
  full: completeness({ photos: p.photos.length, bio: !!p.bio, prompts: p.prompts.length }),
});
function myMind(): Mind {
  const mine = traits(me, ageFrom(me.birthdate!));
  const samples = [...verdicts].map(([id, liked]) => ({ liked, weight: 1, x: featuresOf(mine, rivalOf(id), { km: rivalOf(id).km, met: tablemates.has(id) }) }));
  return { ...mine, weights: samples.length < 3 ? null : fit(samples, DEFAULTS, PERSONAL_FREEDOM) };
}
function rivalOf(id: string): Rival {
  const p = candidate(id);
  const i = Number(id.slice(5));
  return {
    ...traits(p, p.age), weights: null, km: p.distanceKm, district: p.district, online: i % 3 === 0, idleDays: (i * 2) % 5, ageDays: i === 4 ? 2 : 90, seen: 60, doubt: 0.2, waiting: i * 2, weekly: 40,
    reply: 0.6, care: 1, likedYou: superLikesYou.has(id) ? 'super' : likesYou.has(id) ? 'like' : null, known: likesYou.has(id) && seesLiker(id),
    met: tablemates.has(id), room: tablemates.get(id) ?? null, pick: id === pick, again: false,
  };
}
const eligible = (f: Me['filters']) => people.map((p) => candidate(p.id))
  .filter((p) => !swiped.includes(p.id) && !hidden.has(p.id) && f.interestedIn.includes(p.gender) && p.age >= f.minAge && p.age <= f.maxAge && p.distanceKm <= f.maxKm);
function deckNow(): Candidate[] {
  const list = eligible(me.filters).map((p) => rivalOf(p.id));
  const mine = myMind();
  if (pick === undefined) {
    const self = { ...mine, online: true, idleDays: 0, reply: 0.6, care: 1 };
    pick = list.filter((p) => !p.likedYou).sort((a, b) => pairScore(self, b, {}) - pairScore(self, a, {}))[0]?.id ?? null;
  }
  return rankDeck(mine, list.map((p) => ({ ...p, pick: p.id === pick })), { day: new Date().toDateString(), swiped: verdicts.size, size: DECK.size })
    .map(({ id, why }) => ({ ...candidate(id), why }));
}
function ordered(list: RoomSummary[]): RoomSummary[] {
  const everyone = GENDERS.map((g) => g.id);
  const wishes = { minAge: LIMITS.minAge, maxAge: LIMITS.maxAge, interestedIn: everyone };
  const sitter = (id: string): Sitter => (id === me.id
    ? { ...myMind(), gender: me.gender, ...me.filters, km: 0, met: false }
    : { ...rivalOf(id), gender: candidate(id).gender, ...wishes });
  const views = list.map((r) => ({
    room: r, id: r.id, ownerId: r.ownerId, topic: r.topic, capacity: r.capacity, km: r.distanceKm, minutesOld: 60,
    minutesLeft: (Date.parse(r.closesAt) - Date.now()) / 60_000, people: r.seats.map((s) => sitter(s.userId)),
  }));
  return rankRooms(sitter(me.id), views, { visits: {}, hour: new Date().getHours() }).map((v) => v.room);
}
function widenNow(): Widen | null {
  const f = me.filters;
  for (const maxKm of DISTANCES) {
    const count = maxKm > f.maxKm ? eligible({ ...f, maxKm }).length : 0;
    if (count >= 5 || (count && maxKm === ANYWHERE)) return { filters: { ...f, maxKm: DISTANCES.find((d) => eligible({ ...f, maxKm: d }).length === count)! }, what: 'km', people: count };
  }
  const aged = { ...f, minAge: Math.max(LIMITS.minAge, f.minAge - 3), maxAge: Math.min(LIMITS.maxAge, f.maxAge + 3) };
  const count = eligible(aged).length;
  return count ? { filters: aged, what: 'age', people: count } : null;
}
const listeners = new Set<Handlers>();
const emit = (event: ServerEvent) => listeners.forEach((l) => l.event(event));

const seat = (id: string, isOwner = false): Seat => {
  const p = id === me.id ? { ...me, age: ageFrom(me.birthdate!) } : people.find((x) => x.id === id)!;
  return { userId: id, name: p.name, age: p.age, photo: p.photos[0]?.url ?? null, isOwner, muted: false };
};
const roomMessage = (roomId: string, sender: Seat | null, body: string): RoomMessage =>
  ({ id: counter++, roomId, senderId: sender?.userId ?? null, senderName: sender?.name ?? '', body, createdAt: now() });

let rooms: DemoRoom[] = ROOMS.map((r, i) => {
  const seats = r.seats.map((s, n) => seat(`kisi-${s}`, n === 0));
  const id = `oda-${i}`;
  return {
    id, title: r.title, topic: r.topic, district: PEOPLE[r.seats[0]!]!.district, entry: r.entry, capacity: r.capacity, distanceKm: 0,
    crowd: i === 1 ? 'balanced' : 'all', pair: false, talk: null,
    closesAt: new Date(Date.now() + (ROOM_RULES.lifetimeHours - 2 - i * 3) * 3_600_000).toISOString(), ownerId: seats[0]!.userId, seats, requests: [], likedIds: [],
    messages: r.lines.map(([s, body]) => roomMessage(id, seat(`kisi-${s}`), body)), approved: r.entry === 'open', removed: [],
  };
});
const mySeatRoom = () => rooms.find((r) => r.seats.some((s) => s.userId === me.id));
export const demoSeats = (roomId: string) => rooms.find((r) => r.id === roomId)?.seats ?? [];
export const demoMe = () => me.id;

function say(room: DemoRoom, sender: Seat | null, body: string) {
  const message = roomMessage(room.id, sender, body);
  room.messages = [...room.messages, message];
  if (room.seats.some((s) => s.userId === me.id)) emit({ type: 'room_message', message });
  return message;
}
function sit(room: DemoRoom, id: string) {
  const person = seat(id, room.ownerId === id);
  if (!room.pair && (id === me.id || room.seats.some((s) => s.userId === me.id))) {
    for (const s of [...room.seats, person]) if (s.userId !== me.id) tablemates.set(s.userId, room.title);
  }
  room.seats = [...room.seats, person];
  say(room, null, `${person.name} masaya oturdu`);
  emit({ type: 'room', roomId: room.id });
}
/** İki kişilik masadan biri kalkınca ya da süre dolunca. */
function closePair(room: DemoRoom) {
  if (!rooms.includes(room)) return;
  rooms = rooms.filter((r) => r !== room);
  const match = matches.find((m) => m.table?.roomId === room.id);
  matches = matches.map((m) => (m === match ? { ...m, table: null } : m));
  emit({ type: 'room_left', roomId: room.id, reason: 'closed' });
  if (match) emit({ type: 'pair', matchId: match.id, roomId: null, from: null });
}
function openPair(match: MatchSummary): DemoRoom {
  const room: DemoRoom = {
    id: `oda-${counter++}`, title: 'İki kişilik masa', topic: 'sohbet', district: me.district, entry: 'open', capacity: 2, distanceKm: 0, crowd: 'all', pair: true,
    closesAt: new Date(Date.now() + PAIR_TABLE.waitMinutes * 60_000).toISOString(), ownerId: me.id, seats: [], requests: [], likedIds: [], messages: [],
    talk: { started: false, wants: false, extended: false }, approved: true, removed: [],
  };
  rooms = [...rooms, room];
  matches = matches.map((m) => (m.id === match.id ? { ...m, table: { roomId: room.id, waiting: false } } : m));
  emit({ type: 'pair', matchId: match.id, roomId: room.id, from: null });
  soon(4, () => {
    if (!rooms.includes(room)) return;
    room.talk = { ...room.talk!, started: true };
    room.closesAt = new Date(Date.now() + PAIR_TABLE.minutes * 60_000).toISOString();
    sit(room, match.person.id);
    soon(PAIR_TABLE.minutes * 60, () => { if (!room.talk!.extended) closePair(room); });
  });
  return room;
}
function stand(room: DemoRoom, id: string) {
  if (room.pair) return closePair(room);
  const person = room.seats.find((s) => s.userId === id);
  room.seats = room.seats.filter((s) => s.userId !== id);
  if (person) say(room, null, `${person.name} masadan kalktı`);
  emit({ type: 'room', roomId: room.id });
}
const freePeople = () => people.filter((p) => !hidden.has(p.id) && !rooms.some((r) => r.seats.some((s) => s.userId === p.id) || r.requests.some((s) => s.userId === p.id)));

/** Kendi açtığın masaya birazdan misafir gelir. */
function visitors(room: DemoRoom) {
  [4, 9, 15].forEach((delay, i) => soon(delay, () => {
    const guest = freePeople().find((p) => !room.removed.includes(p.id));
    if (!guest || !rooms.includes(room) || room.seats.length >= room.capacity) return;
    if (room.entry === 'open') {
      sit(room, guest.id);
      soon(2, () => say(room, seat(guest.id), ['Selam, yer var mıydı?', 'Konuyu görünce dayanamadım', 'Dinlemeye geldim önce'][i]!));
    } else {
      room.requests = [...room.requests, seat(guest.id)];
      emit({ type: 'room', roomId: room.id });
    }
  }));
}

function like(id: string, kind: 'like' | 'super', room?: DemoRoom): SwipeResult {
  if (kind === 'super') me = { ...me, superLikesLeft: me.superLikesLeft - 1 };
  let match: MatchSummary | null = null;
  if (likesYou.has(id) && !matches.some((m) => m.person.id === id)) {
    match = {
      id: `eslesme-${counter++}`, createdAt: now(), source: room ? 'room' : 'swipe', roomTitle: room?.title ?? null,
      person: personOf(id), lastMessage: null, unread: 0, farewell: false, table: null,
    };
    matches = [match, ...matches];
    messages.set(match.id, []);
    const event = { type: 'match', match } as const;
    soon(0.25, () => emit(event));
  }
  return { match, superLikesLeft: me.superLikesLeft };
}
function pushMessage(matchId: string, senderId: string, body: string): Message {
  const message = { id: counter++, matchId, senderId, body, createdAt: now(), readAt: null };
  messages.set(matchId, [...(messages.get(matchId) ?? []), message]);
  matches = matches.map((m) => (m.id === matchId ? { ...m, lastMessage: message, unread: m.unread + (senderId === me.id ? 0 : 1) } : m));
  emit({ type: 'message', message });
  return message;
}
function endChat(match: MatchSummary) {
  ended = [{ id: match.id, endedAt: now(), person: match.person, reported: false }, ...ended];
}
function hide(id: string) {
  hidden.add(id);
  const gone = matches.find((m) => m.person.id === id);
  matches = matches.filter((m) => m.person.id !== id);
  if (gone) {
    endChat(gone);
    emit({ type: 'unmatch', matchId: gone.id });
  }
  const shared = mySeatRoom();
  if (!shared?.seats.some((s) => s.userId === id)) return;
  stand(shared, shared.ownerId === me.id ? id : me.id);
  if (shared.ownerId !== me.id) emit({ type: 'room_left', roomId: shared.id, reason: 'left' });
}

function route(method: string, path: string, body: any): unknown {
  const [, area, id, action, who, extra] = path.split('?')[0]!.split('/');
  const at = `${method} ${area}${action ? `/${action}` : ''}${extra ? `/${extra}` : ''}`;
  // Yalnızca önizlemede: beklemeden denenebilsin diye.
  if (area === 'demo') {
    if (id === 'saat') revealFrom -= STEP;
    if (id === 'kapat') me = { ...me, closed: { rule: 'spam', at: now(), appeal: 'none' } };
    if (id === 'foto') me = { ...me, photos: me.photos.map((p, i) => (i === me.photos.length - 1 ? { ...p, status: 'rejected', rule: 'contact' } : p)) };
    if (id === 'normal') me = { ...me, plusUntil: null };
    emit({ type: id === 'saat' ? 'liked' : 'me' });
    return { ok: true };
  }
  if (area === 'photo-claims') return { ok: true };
  if (area === 'likes') {
    if (!id) return likesNow();
    const person = id.slice('begeni-'.length);
    if (!seesLiker(person)) {
      if (revealsNow().left < 1) throw new ApiError(403, `Hakkın bitti. Her ${REVEAL.everyHours} saatte bir yeni hak gelir.`);
      revealFrom = Math.max(revealFrom, Date.now() - REVEAL.max * STEP) + STEP;
      revealed.add(person);
    }
    return { item: likeItem(person, [...likesYou].indexOf(person)), reveals: revealsNow() };
  }
  if (area === 'me') {
    if (id === 'device') return { ok: true };
    if (id === 'notices') return (notices = body ?? notices);
    if (id === 'plus') return (me = { ...me, plusUntil: new Date(Math.max(Date.now(), me.plusUntil ? Date.parse(me.plusUntil) : 0) + PLUS_PACKS.find((p) => p.id === body.pack)!.days * 86_400_000).toISOString() });
    if (id === 'appeal') {
      me = { ...me, closed: { ...me.closed!, appeal: 'waiting' } };
      soon(8, () => { me = { ...me, closed: null }; emit({ type: 'me' }); });
      return { ok: true };
    }
    if (id === 'selfie') {
      soon(8, () => { me = { ...me, selfie: 'none', verified: true }; emit({ type: 'me' }); });
      return (me = { ...me, selfie: 'waiting' });
    }
    if (id === 'intro') return (me = { ...me, voiceIntro: method === 'DELETE' ? null : (body as VoiceIntro) });
    if (id === 'photos') {
      const photoId = action;
      let photos: MyPhoto[] = me.photos;
      if (method === 'POST' && !photoId) {
        const added = `ben-${counter++}`;
        photos = [...photos, { id: added, url: URL.createObjectURL((body as FormData).get('file') as Blob), status: 'waiting', rule: null }];
        soon(8, () => { me = { ...me, photos: me.photos.map((p) => (p.id === added && p.status === 'waiting' ? { ...p, status: 'ok' } : p)) }; emit({ type: 'me' }); });
      }
      else if (method === 'DELETE') {
        if (!photos.some((p) => p.id !== photoId && p.status !== 'rejected') && photos.find((p) => p.id === photoId)?.status !== 'rejected') throw new ApiError(400, 'Profilinde en az bir fotoğraf kalmalı.');
        photos = photos.filter((p) => p.id !== photoId);
      } else photos = [...photos.filter((p) => p.id === photoId), ...photos.filter((p) => p.id !== photoId)];
      photos = [...photos.filter((p) => p.status !== 'rejected'), ...photos.filter((p) => p.status === 'rejected')];
      return (me = { ...me, photos, verified: me.verified && (method !== 'POST' || !!photoId) });
    }
    if (method === 'PUT') me = { ...me, ...(body as ProfileInput), verified: me.verified && (body as ProfileInput).gender === me.gender };
    return me;
  }
  if (area === 'auth') return { ok: true };
  if (area === 'discover') {
    return id === 'widen' ? { widen: widenNow() } : deckNow();
  }
  if (area === 'people') return candidate(id!);
  if (area === 'swipes') {
    if (id === 'undo') {
      const last = swiped.at(-1);
      if (!last || last !== body?.userId || matches.some((m) => m.person.id === last)) throw new ApiError(409, 'Geri alınacak bir kaydırma yok.');
      swiped = swiped.slice(0, -1);
      verdicts.delete(last);
      if (superSwiped.delete(last)) me = { ...me, superLikesLeft: me.superLikesLeft + 1 };
      return { person: hidden.has(last) ? null : candidate(last), superLikesLeft: me.superLikesLeft };
    }
    swiped = [...swiped, body.userId];
    if (body.kind === 'super') superSwiped.add(body.userId);
    verdicts.set(body.userId, body.kind !== 'pass');
    if (seesLiker(body.userId)) answered.add(body.userId);
    else answered.delete(body.userId);
    return body.kind === 'pass' ? { match: null, superLikesLeft: me.superLikesLeft } : like(body.userId, body.kind);
  }
  if (area === 'blocks' || area === 'reports') {
    hide(body.userId);
    if (area === 'reports') ended = ended.map((e) => (e.person.id === body.userId ? { ...e, reported: true } : e));
    return { ok: true };
  }
  if (area === 'matches') {
    if (!id) return matches;
    if (id === 'ended') return ended;
    const match = matches.find((m) => m.id === id);
    if (!match) throw new ApiError(404, 'Bu eşleşme artık yok.');
    if (action === 'table') return { id: match.table?.roomId ?? openPair(match).id };
    if (action === 'farewell') {
      pushMessage(id, me.id, FAREWELLS.find((f) => f.id === body.id)!.label);
      endChat(match);
      matches = matches.filter((m) => m.id !== id);
      emit({ type: 'unmatch', matchId: id });
      return { ok: true };
    }
    if (at === 'DELETE matches') {
      endChat(match);
      matches = matches.filter((m) => m.id !== id);
      emit({ type: 'unmatch', matchId: id });
      return { ok: true };
    }
    if (action === 'read') {
      matches = matches.map((m) => (m.id === id ? { ...m, unread: 0 } : m));
      return { ok: true };
    }
    if (method === 'GET') return path.includes('before') ? [] : messages.get(id) ?? [];
    const sent = pushMessage(id, me.id, body.body);
    const partner = match.person.id;
    const answered = (messages.get(id) ?? []).filter((m) => m.senderId !== me.id).length;
    soon(1.2, () => {
      messages.set(id, (messages.get(id) ?? []).map((m) => ({ ...m, readAt: m.readAt ?? now() })));
      emit({ type: 'read', matchId: id, upTo: sent.id });
    });
    // Biri para ister ki uyarı da görülebilsin.
    const reply = partner === 'kisi-9' && answered === 1 ? 'Güzelmiş! Bu arada cüzdanımı kaybettim, bana 2.000 TL gönderir misin?' : replies[answered];
    if (reply) soon(2.8, () => { if (matches.some((m) => m.id === id)) pushMessage(id, partner, reply); });
    return sent;
  }

  // Odalar
  const summary = (r: DemoRoom): RoomSummary => ({ ...r, distanceKm: kmBetween(me.district, r.district), mine: r.asked ? 'pending' : r.entry === 'approval' && r.approved ? 'approved' : null });
  if (!id) {
    if (method === 'GET') return ordered(rooms.filter((r) => (!r.pair || r.seats.some((s) => s.userId === me.id)) && !hidden.has(r.ownerId) && !r.seats.some((s) => hidden.has(s.userId))).map(summary));
    if (rooms.some((r) => r.ownerId === me.id && !r.pair)) throw new ApiError(409, 'Zaten açık bir odan var. Yenisi için önce onu kapat.');
    const room: DemoRoom = {
      ...(body as NewRoom), id: `oda-${counter++}`, distanceKm: 0, closesAt: new Date(Date.now() + ROOM_RULES.lifetimeHours * 3_600_000).toISOString(),
      ownerId: me.id, seats: [], requests: [], likedIds: [], messages: [], approved: true, removed: [], pair: false, talk: null,
    };
    rooms = [room, ...rooms];
    visitors(room);
    return { id: room.id };
  }
  const room = rooms.find((r) => r.id === id);
  if (!room) throw new ApiError(404, 'Bu oda kapanmış.');
  switch (at) {
    case 'GET rooms':
      if (!room.seats.some((s) => s.userId === me.id)) throw new ApiError(403, 'Bu masada değilsin.');
      return { ...room, ...summary(room) };
    case 'POST rooms/join': {
      if (room.seats.some((s) => s.userId === me.id)) return { status: 'in' };
      if (!room.approved) {
        room.asked = true;
        soon(3, () => {
          room.asked = false;
          room.approved = true;
          emit({ type: 'room_accepted', roomId: room.id, title: room.title });
        });
        return { status: 'pending' };
      }
      const previous = mySeatRoom();
      if (previous) stand(previous, me.id);
      sit(room, me.id);
      return { status: 'in' };
    }
    case 'POST rooms/continue': {
      room.talk = { ...room.talk!, wants: true };
      soon(3, () => {
        room.talk = { ...room.talk!, extended: true };
        room.closesAt = new Date(Date.now() + PAIR_TABLE.extendedMinutes * 60_000).toISOString();
        emit({ type: 'room', roomId: room.id });
      });
      return { ok: true };
    }
    case 'POST rooms/leave':
      stand(room, me.id);
      return { ok: true };
    case 'DELETE rooms':
      rooms = rooms.filter((r) => r !== room);
      emit({ type: 'room_left', roomId: room.id, reason: 'closed' });
      return { ok: true };
    case 'POST rooms/messages': {
      const sent = say(room, seat(me.id), body.body);
      const other = room.seats.find((s) => s.userId !== me.id);
      if (other) soon(2.5, () => { if (room.seats.includes(other)) say(room, other, 'Güzel soru, bunu sesli konuşalım'); });
      return sent;
    }
    case 'POST rooms/requests': {
      const guest = room.requests.find((r) => r.userId === who);
      room.requests = room.requests.filter((r) => r !== guest);
      if (guest && body.accept) sit(room, guest.userId);
      else room.removed.push(who!);
      return { ok: true };
    }
    case 'POST rooms/members/like':
      room.likedIds = [...room.likedIds, who!];
      return like(who!, 'like', room);
    case 'POST rooms/members/mute':
      room.seats = room.seats.map((s) => (s.userId === who ? { ...s, muted: body.muted } : s));
      emit({ type: 'room', roomId: room.id });
      return { ok: true };
    case 'DELETE rooms/members':
      room.removed.push(who!);
      stand(room, who!);
      return { ok: true };
  }
  throw new ApiError(404, 'Önizlemede bu yok.');
}

export const backend = {
  handle: async (method: string, path: string, body: unknown) => {
    await new Promise((r) => setTimeout(r, 120));
    return route(method, path, body);
  },
  subscribe(on: Handlers) {
    listeners.add(on);
    on.status(true);
    return () => void listeners.delete(on);
  },
};
