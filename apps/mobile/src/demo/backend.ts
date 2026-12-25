// Sunucusuz önizleme (EXPO_PUBLIC_DEMO=1). Sunucunun davranışını bellekte taklit eder, kişiler uydurmadır.
// Kuralların asıl yeri sunucudur; burada yalnızca ekranların gezilebilmesi için gereken kadarı var.
import { PEOPLE, portrait, ROOMS } from '@wimble/demo';
import {
  ageFrom, DISTRICTS, LIMITS, ROOM_RULES,
  type Candidate, type DistrictId, type MatchSummary, type Me, type Message, type Photo, type ProfileInput, type RoomDetail, type RoomMessage, type RoomSummary, type Seat, type ServerEvent, type SwipeResult,
} from '@wimble/shared';
import { ApiError, type NewRoom } from '@/lib/api';

type Handlers = { event: (event: ServerEvent) => void; status: (online: boolean) => void };
type DemoRoom = RoomDetail & { approved: boolean; removed: string[] };

const picture = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const now = () => new Date().toISOString();
const soon = (seconds: number, work: () => void) => setTimeout(work, seconds * 1000);
let counter = 1;

function km(a: DistrictId, b: DistrictId) {
  const [x, y] = [DISTRICTS.find((d) => d.id === a)!, DISTRICTS.find((d) => d.id === b)!];
  return Math.round(Math.hypot((x.lat - y.lat) * 111, (x.lng - y.lng) * 84));
}

const people: Candidate[] = PEOPLE.map((p, i) => ({
  id: `kisi-${i}`, name: p.name, age: p.age, gender: p.gender, intent: p.intent, bio: p.bio, prompts: p.prompts, interests: p.interests, district: p.district,
  photos: p.looks.map((look, n) => ({ id: `foto-${i}-${n}`, url: picture(portrait(look, n ? 1.12 : 1)) })),
  distanceKm: 0, superLikedYou: i === 2,
}));
/** Seni zaten beğenmiş olanlar: önizlemede eşleşme ekranı görülebilsin diye. */
const likesYou = new Set(['kisi-0', 'kisi-2', 'kisi-3', 'kisi-7']);
const replies = ['Ha şöyle, sonunda biri sordu!', 'Bunu yüz yüze anlatmam lazım aslında.', 'Peki sen? Aynı soruyu sana soruyorum.', 'Bir masa açsana, sesli konuşalım.'];

let me: Me = {
  id: 'ben', phone: '', name: 'Misafir', birthdate: '1998-04-02', gender: 'woman', intent: 'open', bio: 'Wimble’ı deniyorum.', prompts: [{ id: 'table', answer: 'Bu masaya seni ne getirdi?' }],
  interests: ['Kahve', 'Konser', 'Yürüyüş'], district: 'kadikoy', onboarded: true, superLikesLeft: LIMITS.superLikesPerDay,
  photos: [{ id: 'ben-0', url: picture(portrait({ skin: '#e8b48f', hair: '#7a2f1d', style: 'bob', top: '#c5dc7e', bg: ['#2a0a18', '#57203a', '#b3123f'], scene: 'sun', glasses: true })) }],
  filters: { minAge: 18, maxAge: 99, maxKm: 30, interestedIn: ['woman', 'man', 'nonbinary'] },
};
let swiped: string[] = [];
let matches: MatchSummary[] = [];
const messages = new Map<string, Message[]>();
const hidden = new Set<string>();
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
  room.seats = [...room.seats, person];
  say(room, null, `${person.name} masaya oturdu`);
  emit({ type: 'room', roomId: room.id });
}
function stand(room: DemoRoom, id: string) {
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
    const p = people.find((x) => x.id === id)!;
    match = {
      id: `eslesme-${counter++}`, createdAt: now(), source: room ? 'room' : 'swipe', roomTitle: room?.title ?? null,
      person: { id, name: p.name, age: p.age, photo: p.photos[0]!.url }, lastMessage: null, unread: 0,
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
function hide(id: string) {
  hidden.add(id);
  const gone = matches.find((m) => m.person.id === id);
  matches = matches.filter((m) => m.person.id !== id);
  if (gone) emit({ type: 'unmatch', matchId: gone.id });
  const shared = mySeatRoom();
  if (!shared?.seats.some((s) => s.userId === id)) return;
  stand(shared, shared.ownerId === me.id ? id : me.id);
  if (shared.ownerId !== me.id) emit({ type: 'room_left', roomId: shared.id, reason: 'left' });
}

function route(method: string, path: string, body: any): unknown {
  const [, area, id, action, who, extra] = path.split('?')[0]!.split('/');
  const at = `${method} ${area}${action ? `/${action}` : ''}${extra ? `/${extra}` : ''}`;
  if (area === 'me') {
    if (id === 'photos') {
      const photoId = action;
      let photos: Photo[] = me.photos;
      if (method === 'POST' && !photoId) photos = [...photos, { id: `ben-${counter++}`, url: URL.createObjectURL((body as FormData).get('file') as Blob) }];
      else if (method === 'DELETE') {
        if (photos.length === 1) throw new ApiError(400, 'Profilinde en az bir fotoğraf kalmalı.');
        photos = photos.filter((p) => p.id !== photoId);
      } else photos = [...photos.filter((p) => p.id === photoId), ...photos.filter((p) => p.id !== photoId)];
      return (me = { ...me, photos });
    }
    if (method === 'PUT') me = { ...me, ...(body as ProfileInput) };
    return me;
  }
  if (area === 'auth') return { ok: true };
  if (area === 'discover') {
    const f = me.filters;
    return people.map((p) => ({ ...p, distanceKm: km(me.district, p.district) }))
      .filter((p) => !swiped.includes(p.id) && !hidden.has(p.id) && f.interestedIn.includes(p.gender) && p.age >= f.minAge && p.age <= f.maxAge && p.distanceKm <= f.maxKm)
      .sort((a, b) => Number(b.superLikedYou) - Number(a.superLikedYou));
  }
  if (area === 'people') return { ...people.find((p) => p.id === id)!, distanceKm: km(me.district, people.find((p) => p.id === id)!.district) };
  if (area === 'swipes') {
    if (id === 'undo') {
      const last = swiped.pop();
      swiped = [...swiped];
      return { person: people.find((p) => p.id === last) ?? null, superLikesLeft: me.superLikesLeft };
    }
    swiped = [...swiped, body.userId];
    return body.kind === 'pass' ? { match: null, superLikesLeft: me.superLikesLeft } : like(body.userId, body.kind);
  }
  if (area === 'blocks' || area === 'reports') return hide(body.userId), { ok: true };
  if (area === 'matches') {
    if (!id) return matches;
    if (at === 'DELETE matches') {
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
    const partner = matches.find((m) => m.id === id)!.person.id;
    const answered = (messages.get(id) ?? []).filter((m) => m.senderId !== me.id).length;
    soon(1.2, () => {
      messages.set(id, (messages.get(id) ?? []).map((m) => ({ ...m, readAt: m.readAt ?? now() })));
      emit({ type: 'read', matchId: id, upTo: sent.id });
    });
    if (replies[answered]) soon(2.8, () => { if (matches.some((m) => m.id === id)) pushMessage(id, partner, replies[answered]!); });
    return sent;
  }

  // Odalar
  const summary = (r: DemoRoom): RoomSummary => ({ ...r, distanceKm: km(me.district, r.district) });
  if (!id) {
    if (method === 'GET') return rooms.filter((r) => !hidden.has(r.ownerId) && !r.seats.some((s) => hidden.has(s.userId))).map(summary).sort((a, b) => Number(b.ownerId === me.id) - Number(a.ownerId === me.id) || a.distanceKm - b.distanceKm);
    if (rooms.some((r) => r.ownerId === me.id)) throw new ApiError(409, 'Zaten açık bir odan var. Yenisi için önce onu kapat.');
    const room: DemoRoom = {
      ...(body as NewRoom), id: `oda-${counter++}`, distanceKm: 0, closesAt: new Date(Date.now() + ROOM_RULES.lifetimeHours * 3_600_000).toISOString(),
      ownerId: me.id, seats: [], requests: [], likedIds: [], messages: [], approved: true, removed: [],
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
        soon(3, () => {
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
