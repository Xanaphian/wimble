import type { FastifyInstance } from 'fastify';
import { rankRooms, type Sitter } from '@wimble/rank';
import {
  ageFrom, CROWDS, DISTRICTS, LIMITS, PAIR_TABLE, ROOM_RULES, ROOM_TOPICS,
  type Crowd, type DistrictId, type Gender, type JoinResult, type RoomDetail, type RoomEntry, type RoomMessage, type RoomSummary, type RoomTopic, type Seat,
} from '@wimble/shared';
import { z } from 'zod';
import { one, pool, rows, transaction, type Db } from './db.ts';
import { HttpError, isUniqueViolation } from './errors.ts';
import { hub } from './hub.ts';
import { notices } from './notices.ts';
import { recordSwipe } from './matches.ts';
import { photoUrl } from './profiles.ts';
import { loadMinds, loadModel } from './ranking.ts';
import { voice, voiceGrant } from './voice.ts';

type RoomRow = {
  id: string; owner_id: string; title: string; topic: RoomTopic; district: DistrictId; entry: RoomEntry;
  capacity: number; closes_at: Date; created_at: Date; km: number;
  crowd: Crowd; match_id: string | null; started_at: Date | null; wants: string[];
};
type SeatRow = { room_id: string; user_id: string; status: string; name: string; birthdate: string; file: string | null; muted: boolean; is_owner: boolean };
type RoomMessageRow = { id: number; room_id: string; sender_id: string | null; sender_name: string; body: string; created_at: Date };

const OPEN = 'closed_at is null and closes_at > now()';
const GONE = 'Bu oda kapanmış.';

const toSeat = (s: SeatRow): Seat => ({
  userId: s.user_id, name: s.name, age: ageFrom(s.birthdate), photo: s.file && photoUrl(s.file), isOwner: s.is_owner, muted: s.muted,
});
const toMessage = (m: RoomMessageRow): RoomMessage => ({
  id: m.id, roomId: m.room_id, senderId: m.sender_id, senderName: m.sender_name, body: m.body, createdAt: m.created_at.toISOString(),
});

async function membersOf(roomIds: string[], statuses: string[]): Promise<Map<string, SeatRow[]>> {
  const list = await rows<SeatRow>(
    pool,
    `select rm.room_id, rm.user_id, rm.status, rm.muted, u.name, u.birthdate, r.owner_id = u.id as is_owner,
       (select file from photos p where p.user_id = u.id and p.shown order by position limit 1) as file
     from room_members rm join users u on u.id = rm.user_id join rooms r on r.id = rm.room_id
     where rm.room_id = any($1) and rm.status = any($2)
     order by is_owner desc, rm.joined_at`,
    [roomIds, statuses]);
  return Map.groupBy(list, (s) => s.room_id);
}

const toSummary = (r: RoomRow, seats: SeatRow[], mine: RoomSummary['mine'] = null): RoomSummary => ({
  id: r.id, title: r.title, topic: r.topic, district: r.district, entry: r.entry, capacity: r.capacity,
  closesAt: r.closes_at.toISOString(), ownerId: r.owner_id, distanceKm: Math.round(r.km), seats: seats.map(toSeat),
  crowd: r.crowd, pair: r.match_id !== null, mine,
});

const occupantIds = async (roomId: string) =>
  (await rows<{ user_id: string }>(pool, `select user_id from room_members where room_id = $1 and status = 'in'`, [roomId])).map((r) => r.user_id);

/** Masadakilere "oda değişti" der; istemciler güncel hâlini kendileri çeker. */
async function announce(roomId: string, alsoTell: string[] = []) {
  hub.send(new Set([...(await occupantIds(roomId)), ...alsoTell]), { type: 'room', roomId });
}

/** `aboutId`: odanın kendi yazdığı satırda adı geçen kişi. Hesabı silinince satır da silinir. */
async function post(roomId: string, sender: { id: string; name: string } | null, body: string, aboutId: string | null = null): Promise<RoomMessage> {
  const message = toMessage((await one<RoomMessageRow>(
    pool, 'insert into room_messages (room_id, sender_id, sender_name, body, about_id) values ($1, $2, $3, $4, $5) returning *',
    [roomId, sender?.id ?? null, sender?.name ?? '', body, aboutId]))!);
  hub.send(await occupantIds(roomId), { type: 'room_message', message });
  return message;
}

async function seatOf(roomId: string, userId: string) {
  const seat = await one<{ name: string; muted: boolean; joined_at: Date; owner_id: string }>(
    pool,
    `select u.name, rm.muted, rm.joined_at, r.owner_id from room_members rm
     join users u on u.id = rm.user_id join rooms r on r.id = rm.room_id
     where rm.room_id = $1 and rm.user_id = $2 and rm.status = 'in' and r.${OPEN.replace('and ', 'and r.')}`,
    [roomId, userId]);
  if (!seat) throw new HttpError(403, 'Bu masada değilsin.');
  return seat;
}

async function requireOwner(roomId: string, userId: string) {
  if (!(await one(pool, `select 1 from rooms where id = $1 and owner_id = $2 and match_id is null and ${OPEN}`, [roomId, userId]))) {
    throw new HttpError(403, 'Bunu yalnızca oda sahibi yapabilir.');
  }
}

async function leaveRoom(roomId: string, userId: string, reason: 'left' | 'removed') {
  // İki kişilik masadan biri kalkınca görüşme biter.
  if (await one(pool, `select 1 from rooms r join room_members rm on rm.room_id = r.id
    where r.id = $1 and r.match_id is not null and rm.user_id = $2 and rm.status = 'in'`, [roomId, userId])) return closeRoom(roomId);
  const gone = await one<{ name: string }>(
    pool,
    `update room_members rm set status = $3, approved = approved and $3 = 'left' from users u
     where rm.room_id = $1 and rm.user_id = $2 and u.id = rm.user_id and rm.status = 'in' returning u.name`,
    [roomId, userId, reason]);
  if (!gone) return;
  hub.send(userId, { type: 'room_left', roomId, reason });
  await post(roomId, null, reason === 'removed' ? `${gone.name} masadan çıkarıldı` : `${gone.name} masadan kalktı`, userId);
  await announce(roomId);
  // En sonda: ses sunucusu yanıt vermezse masadakiler haberi beklemesin.
  await voice.remove(roomId, userId);
}

export async function leaveCurrentRoom(userId: string) {
  const current = await one<{ room_id: string }>(pool, `select room_id from room_members where user_id = $1 and status = 'in'`, [userId]);
  if (current) await leaveRoom(current.room_id, userId, 'left');
}

async function closeRoom(roomId: string) {
  const closed = await one<{ match_id: string | null }>(pool, 'update rooms set closed_at = now() where id = $1 and closed_at is null returning match_id', [roomId]);
  if (!closed) return;
  const members = await rows<{ user_id: string }>(
    pool,
    `with before as (select user_id from room_members where room_id = $1 and status in ('in', 'pending'))
     , upd as (update room_members set status = 'left' where room_id = $1 and status in ('in', 'pending'))
     select user_id from before`, [roomId]);
  hub.send(members.map((m) => m.user_id), { type: 'room_left', roomId, reason: 'closed' });
  if (closed.match_id) {
    const pair = await one<{ a: string; b: string }>(pool, 'select a, b from matches where id = $1', [closed.match_id]);
    if (pair) hub.send([pair.a, pair.b], { type: 'pair', matchId: closed.match_id, roomId: null, from: null });
  }
  await voice.close(roomId);
}

export async function closePairTable(matchId: string) {
  const table = await one<{ id: string }>(pool, 'select id from rooms where match_id = $1 and closed_at is null', [matchId]);
  if (table) await closeRoom(table.id);
}

/** Eşleşen iki kişinin masası: ikisi de oturunca süre başlar, süre dolunca kendiliğinden kapanır. */
export async function openPairTable(matchId: string, userId: string, partnerId: string): Promise<string> {
  const find = async () => (await one<{ id: string }>(pool, `select id from rooms where match_id = $1 and ${OPEN}`, [matchId]))?.id;
  const open = await find();
  if (open) return open;
  await closePairTable(matchId);
  const today = await one<{ n: number }>(pool, `select count(*) as n from rooms where match_id = $1 and created_at > now() - interval '1 day'`, [matchId]);
  if (today!.n >= PAIR_TABLE.perDay) throw new HttpError(429, 'Bugün yeterince masa kurdunuz. Yarın yeniden dene.');
  let table;
  try {
    table = await one<{ id: string; name: string }>(
      pool,
      `insert into rooms (owner_id, match_id, title, topic, district, lat, lng, entry, capacity, closes_at)
       select id, $2, 'İki kişilik masa', 'sohbet', district, lat, lng, 'open', 2, now() + make_interval(mins => $3) from users where id = $1
       returning id, (select name from users where id = $1) as name`, [userId, matchId, PAIR_TABLE.waitMinutes]);
  } catch (error) {
    const theirs = isUniqueViolation(error, 'rooms_one_open_per_match') ? await find() : null;
    if (!theirs) throw error;
    return theirs;
  }
  await joinRoom(table!.id, userId);
  hub.send(partnerId, { type: 'pair', matchId, roomId: table!.id, from: table!.name });
  notices.pair(partnerId, matchId, table!.name);
  hub.send(userId, { type: 'pair', matchId, roomId: table!.id, from: null });
  return table!.id;
}

export async function closeOwnRoom(userId: string) {
  for (const own of await rows<{ id: string }>(pool, 'select id from rooms where owner_id = $1 and closed_at is null', [userId])) await closeRoom(own.id);
}

/** Engelleme sonrası: iki kişi aynı masada kalamaz. Oda sahibi engellediyse karşı taraf, değilse engelleyen kalkar. */
export async function separate(blockerId: string, blockedId: string) {
  const shared = await one<{ room_id: string; owner_id: string }>(
    pool,
    `select r.id as room_id, r.owner_id from room_members x join room_members y using (room_id) join rooms r on r.id = room_id
     where x.user_id = $1 and y.user_id = $2 and x.status = 'in' and y.status = 'in'`, [blockerId, blockedId]);
  if (!shared) return;
  if (shared.owner_id === blockerId) await leaveRoom(shared.room_id, blockedId, 'removed');
  else await leaveRoom(shared.room_id, blockerId, 'left');
}

/** Kişinin bekleyen ya da kabul edilmiş ama oturulmamış izinlerini geri çeker; `ownerId` verilirse yalnızca onun odalarında. */
export async function withdrawRequests(userId: string, ownerId: string | null = null) {
  const waiting = await rows<{ room_id: string; owner_id: string }>(
    pool,
    `update room_members rm set status = 'left', approved = false from rooms r
     where r.id = rm.room_id and rm.user_id = $1 and rm.status in ('pending', 'approved') and ($2::uuid is null or r.owner_id = $2)
     returning rm.room_id, r.owner_id`, [userId, ownerId]);
  for (const r of waiting) {
    hub.send(r.owner_id, { type: 'room', roomId: r.room_id });
    hub.send(userId, { type: 'room', roomId: r.room_id });
  }
}

async function assertNoBlocks(db: Db, roomId: string, userId: string) {
  const blocked = await one(
    db,
    `select 1 from rooms r where r.id = $1 and (is_blocked(r.owner_id, $2) or exists (
       select 1 from room_members rm where rm.room_id = r.id and rm.status = 'in' and is_blocked(rm.user_id, $2)))`,
    [roomId, userId]);
  // Kimin engellediği belli olmasın diye genel bir yanıt.
  if (blocked) throw new HttpError(403, 'Bu odaya şu an girilemiyor.');
}

/** Yalnızca kadınlar ya da dengeli oda kuralı. Onay istenirken de, otururken de bakılır. */
async function assertCrowd(db: Db, roomId: string, room: { capacity: number; crowd: Crowd; owner_id: string }, userId: string) {
  if (room.crowd === 'all') return;
  const { gender, verified } = (await one<{ gender: Gender; verified: boolean }>(db, 'select gender, verified_at is not null as verified from users where id = $1', [userId]))!;
  if (room.crowd === 'women') {
    if (gender !== 'woman') throw new HttpError(403, 'Bu odaya şu an girilemiyor.');
    // Odayı onaylıyken açan kadın, sonra fotoğraf ekleyip onayını yitirse de kendi odasında kalır.
    if (!verified && userId !== room.owner_id) throw new HttpError(403, 'Bu odaya selfie onayı olan kadınlar girebilir.');
    return;
  }
  if (userId === room.owner_id) return;
  if (gender === 'nonbinary') return;
  // Oda sahibinin sandalyesi kendisi masada değilken de sayılır.
  const same = await one<{ n: number }>(
    db,
    `select count(*) as n from users u where u.gender = $3 and u.id <> $4 and (u.id = $2
       or exists (select 1 from room_members rm where rm.room_id = $1 and rm.user_id = u.id and rm.status = 'in'))`,
    [roomId, room.owner_id, gender, userId]);
  if (same!.n >= Math.ceil(room.capacity / 2)) {
    throw new HttpError(409, `Dengeli oda: ${gender === 'woman' ? 'kadınlara' : 'erkeklere'} ayrılan sandalyeler dolu. Biri kalkınca yeniden dene.`);
  }
}

export async function joinRoom(roomId: string, userId: string): Promise<JoinResult> {
  const already = await one(pool, `select 1 from room_members where room_id = $1 and user_id = $2 and status = 'in'`, [roomId, userId]);
  if (already) return { status: 'in' };

  const decide = (db: Db) => (async (): Promise<{ status: 'in' | 'pending'; ownerId: string }> => {
    const room = await one<{ owner_id: string; capacity: number; entry: RoomEntry; crowd: Crowd; match_id: string | null }>(
      db, `select owner_id, capacity, entry, crowd, match_id from rooms where id = $1 and ${OPEN} for update`, [roomId]);
    if (!room) throw new HttpError(404, GONE);
    const isOwner = room.owner_id === userId;
    if (room.match_id && !(await one(db, 'select 1 from matches where id = $1 and (a = $2 or b = $2) and ended_at is null', [room.match_id, userId]))) throw new HttpError(404, GONE);
    const member = await one<{ status: string; approved: boolean }>(
      db, 'select status, approved from room_members where room_id = $1 and user_id = $2', [roomId, userId]);
    if (member?.status === 'removed' || member?.status === 'denied') throw new HttpError(403, 'Bu odaya şu an girilemiyor.');
    await assertNoBlocks(db, roomId, userId);
    await assertCrowd(db, roomId, room, userId);

    if (room.entry === 'approval' && !isOwner && !member?.approved) {
      await db.query(
        `insert into room_members (room_id, user_id, status) values ($1, $2, 'pending')
         on conflict (room_id, user_id) do update set status = 'pending'`, [roomId, userId]);
      return { status: 'pending', ownerId: room.owner_id };
    }
    // Bir sandalye her zaman oda sahibine ayrılır.
    const others = await one<{ n: number }>(
      db, `select count(*) as n from room_members where room_id = $1 and status = 'in' and user_id <> $2`, [roomId, room.owner_id]);
    if (!isOwner && others!.n >= room.capacity - 1) throw new HttpError(409, 'Masa dolu. Bir sandalye boşalınca yeniden dene.');
    await db.query(`update room_members set status = 'left' where user_id = $1 and status = 'in'`, [userId]);
    await db.query(
      `insert into room_members (room_id, user_id, status, approved) values ($1, $2, 'in', true)
       on conflict (room_id, user_id) do update set status = 'in', joined_at = now()`, [roomId, userId]);
    if (!room.match_id) {
      // Aynı masada oturduğun kişi Keşfet'te öne gelir.
      await db.query(
        `insert into tablemates (a, b, room_id) select least(user_id, $2), greatest(user_id, $2), room_id from room_members
         where room_id = $1 and status = 'in' and user_id <> $2
         on conflict (a, b) do update set room_id = excluded.room_id, met_at = now()`, [roomId, userId]);
    }
    if (room.match_id) {
      await db.query(
        `update rooms set started_at = now(), closes_at = now() + make_interval(mins => $2)
         where id = $1 and started_at is null and (select count(*) from room_members where room_id = $1 and status = 'in') = 2`, [roomId, PAIR_TABLE.minutes]);
    }
    return { status: 'in', ownerId: room.owner_id };
  })();

  const previous = await one<{ room_id: string; name: string }>(
    pool, `select rm.room_id, u.name from room_members rm join users u on u.id = rm.user_id where rm.user_id = $1 and rm.status = 'in'`, [userId]);
  let result;
  try {
    result = await transaction(decide);
  } catch (error) {
    if (isUniqueViolation(error, 'room_members_one_seat')) throw new HttpError(409, 'Aynı anda tek masada oturabilirsin.');
    throw error;
  }
  if (result.status === 'pending') {
    hub.send(result.ownerId, { type: 'room', roomId });
    void notices.seatWanted(result.ownerId, roomId, userId);
    return { status: 'pending' };
  }
  if (previous) {
    if (await one(pool, 'select 1 from rooms where id = $1 and match_id is not null', [previous.room_id])) {
      await closeRoom(previous.room_id);
    } else {
      hub.send(userId, { type: 'room_left', roomId: previous.room_id, reason: 'left' });
      await post(previous.room_id, null, `${previous.name} masadan kalktı`, userId);
      await announce(previous.room_id);
      await voice.remove(previous.room_id, userId);
    }
  }
  const user = await one<{ name: string }>(pool, 'select name from users where id = $1', [userId]);
  await post(roomId, null, `${user!.name} masaya oturdu`, userId);
  await announce(roomId);
  return { status: 'in' };
}

async function loadRoom(roomId: string, userId: string): Promise<RoomDetail> {
  const seat = await seatOf(roomId, userId);
  const room = (await one<RoomRow>(
    pool, 'select r.*, km_between(me.lat, me.lng, r.lat, r.lng) as km from rooms r, users me where r.id = $1 and me.id = $2', [roomId, userId]))!;
  const isOwner = seat.owner_id === userId;
  const members = (await membersOf([roomId], isOwner ? ['in', 'pending'] : ['in'])).get(roomId) ?? [];
  // Masaya sonradan oturan, kendisinden önce yazılanları görmez.
  const messages = await rows<RoomMessageRow>(
    pool, 'select * from room_messages where room_id = $1 and created_at >= $2 order by id desc limit 100', [roomId, seat.joined_at]);
  const liked = await rows<{ to_id: string }>(
    pool, `select to_id from swipes where from_id = $1 and kind <> 'pass' and to_id = any($2)`, [userId, members.map((m) => m.user_id)]);
  return {
    ...toSummary(room, members.filter((m) => m.status === 'in')),
    requests: members.filter((m) => m.status === 'pending').map(toSeat),
    messages: messages.reverse().map(toMessage),
    likedIds: liked.map((l) => l.to_id),
    // Karşı tarafın "devam" dediği yalnızca ikisi de derse belli olur.
    talk: room.match_id ? { started: !!room.started_at, wants: room.wants.includes(userId), extended: room.wants.length > 1 } : null,
  };
}

/** Odaları kişiye göre sıralar: konu, masadakilerle uyum, canlılık, boş yer, uzaklık. */
async function inOrder(userId: string, list: RoomRow[], seats: Map<string, SeatRow[]>): Promise<RoomRow[]> {
  if (list.length < 2) return list;
  type Extra = { id: string; gender: Gender; interested_in: Gender[]; min_age: number; max_age: number; km: number; met: boolean };
  const ids = [...new Set([userId, ...[...seats.values()].flat().map((s) => s.user_id)])];
  const [minds, model, extras, visits, clock] = await Promise.all([
    loadMinds(ids), loadModel(),
    rows<Extra>(
      pool,
      `select u.id, u.gender, u.interested_in, u.min_age, u.max_age, km_between(me.lat, me.lng, u.lat, u.lng) as km,
         exists (select 1 from tablemates t where t.a = least(me.id, u.id) and t.b = greatest(me.id, u.id)) as met
       from users u, users me where me.id = $1 and u.id = any($2)`, [userId, ids]),
    rows<{ topic: RoomTopic; n: number }>(
      pool,
      `select r.topic, count(*) as n from room_members rm join rooms r on r.id = rm.room_id
       where rm.user_id = $1 and rm.status in ('in', 'left') and rm.approved and r.match_id is null and rm.joined_at > now() - interval '60 days' group by r.topic`, [userId]),
    one<{ hour: number }>(pool, `select extract(hour from now() at time zone 'Europe/Istanbul')::int as hour`),
  ]);
  const people = new Map(extras.map((e): [string, Sitter] => [e.id, {
    ...minds.get(e.id)!, gender: e.gender, interestedIn: e.interested_in, minAge: e.min_age, maxAge: e.max_age, km: e.km, met: e.met,
  }]));
  const views = list.map((r) => ({
    row: r, id: r.id, ownerId: r.owner_id, topic: r.topic, capacity: r.capacity, km: r.km,
    minutesLeft: (r.closes_at.getTime() - Date.now()) / 60_000, minutesOld: (Date.now() - r.created_at.getTime()) / 60_000,
    people: (seats.get(r.id) ?? []).flatMap((s) => people.get(s.user_id) ?? []),
  }));
  return rankRooms(people.get(userId)!, views, { visits: Object.fromEntries(visits.map((v) => [v.topic, v.n])), hour: clock!.hour, ...model }).map((v) => v.row);
}

export function roomRoutes(app: FastifyInstance) {
  type Id = { Params: { id: string } };
  type Member = { Params: { id: string; userId: string } };

  app.get('/rooms', async (request) => {
    const list = await rows<RoomRow>(
      pool,
      // `apart`, is_blocked ile aynı koşul: engeller bir kez toplanır, her odadaki herkes için yeniden aranmaz.
      `with apart as materialized (select blocked_id as id from blocks where blocker_id = $1 union all select blocker_id from blocks where blocked_id = $1)
       select r.*, km_between(me.lat, me.lng, r.lat, r.lng) as km from rooms r join users o on o.id = r.owner_id, users me
       where me.id = $1 and r.${OPEN.replace('and ', 'and r.')} and o.closed_at is null and r.owner_id not in (select id from apart)
         and (r.match_id is null or exists (select 1 from room_members rm where rm.room_id = r.id and rm.user_id = me.id and rm.status = 'in'))
         and (r.crowd <> 'women' or (me.gender = 'woman' and me.verified_at is not null) or r.owner_id = me.id)
         and not exists (select 1 from room_members rm join users x on x.id = rm.user_id
           where rm.room_id = r.id and rm.status = 'in' and (x.closed_at is not null or rm.user_id in (select id from apart)))
         and not exists (select 1 from room_members rm where rm.room_id = r.id and rm.user_id = me.id and rm.status in ('removed', 'denied'))
       order by (r.owner_id = me.id) desc, km, r.created_at desc limit 100`,
      [request.userId]);
    const seats = await membersOf(list.map((r) => r.id), ['in']);
    const asked = await rows<{ room_id: string; approved: boolean }>(
      pool, `select room_id, approved from room_members where user_id = $1 and room_id = any($2) and (status = 'pending' or (approved and status in ('approved', 'left')))`,
      [request.userId, list.map((r) => r.id)]);
    const mine = new Map(asked.map((a) => [a.room_id, a.approved ? 'approved' as const : 'pending' as const]));
    return (await inOrder(request.userId, list, seats)).map((r) => toSummary(r, seats.get(r.id) ?? [], mine.get(r.id)));
  });

  app.post('/rooms', async (request) => {
    const input = z.object({
      title: z.string().trim().min(3, 'Odaya en az 3 harflik bir ad ver.').max(LIMITS.roomTitle),
      topic: z.enum(ROOM_TOPICS.map((t) => t.id) as [RoomTopic, ...RoomTopic[]]),
      district: z.enum(DISTRICTS.map((d) => d.id) as [DistrictId, ...DistrictId[]]),
      entry: z.enum(['open', 'approval']),
      capacity: z.number().int().min(ROOM_RULES.minCapacity).max(ROOM_RULES.maxCapacity),
      crowd: z.enum(CROWDS.map((c) => c.id) as [Crowd, ...Crowd[]]).default('all'),
    }).parse(request.body);
    if (input.crowd === 'women' && !(await one(pool, `select 1 from users where id = $1 and gender = 'woman' and verified_at is not null`, [request.userId]))) {
      throw new HttpError(403, 'Yalnızca kadınlara açık odayı selfie onayı olan bir kadın açabilir.');
    }
    const place = DISTRICTS.find((d) => d.id === input.district)!;
    let room;
    try {
      room = await one<{ id: string }>(
        pool,
        `insert into rooms (owner_id, title, topic, district, lat, lng, entry, capacity, closes_at, crowd)
         values ($1, $2, $3, $4, $5, $6, $7, $8, now() + make_interval(hours => $9), $10) returning id`,
        [request.userId, input.title, input.topic, input.district, place.lat, place.lng, input.entry, input.capacity, ROOM_RULES.lifetimeHours, input.crowd]);
    } catch (error) {
      if (isUniqueViolation(error, 'rooms_one_open_per_owner')) throw new HttpError(409, 'Zaten açık bir odan var. Yenisi için önce onu kapat.');
      throw error;
    }
    await joinRoom(room!.id, request.userId);
    return { id: room!.id };
  });

  app.get<Id>('/rooms/:id', (request) => loadRoom(request.params.id, request.userId));
  app.post<Id>('/rooms/:id/join', (request) => joinRoom(request.params.id, request.userId));

  app.post<Id>('/rooms/:id/leave', async (request) => {
    await leaveRoom(request.params.id, request.userId, 'left');
    const cancelled = await one<{ owner_id: string }>(
      pool, `update room_members rm set status = 'left' from rooms r
             where r.id = rm.room_id and rm.room_id = $1 and rm.user_id = $2 and rm.status = 'pending' returning r.owner_id`,
      [request.params.id, request.userId]);
    if (cancelled) hub.send(cancelled.owner_id, { type: 'room', roomId: request.params.id });
    return { ok: true };
  });

  /** İki kişilik masada "devam edelim". İkisi de derse süre uzar. */
  app.post<Id>('/rooms/:id/continue', async (request) => {
    await seatOf(request.params.id, request.userId);
    const table = await one<{ wants: string[] }>(
      pool,
      `update rooms set wants = case when $2 = any(wants) then wants else wants || $2::uuid end,
         closes_at = case when cardinality(wants) = 1 and not $2 = any(wants) then now() + make_interval(mins => $3) else closes_at end
       where id = $1 and match_id is not null and started_at is not null returning wants`,
      [request.params.id, request.userId, PAIR_TABLE.extendedMinutes]);
    if (!table) throw new HttpError(409, 'Karşı taraf henüz oturmadı.');
    if (table.wants.length > 1) await announce(request.params.id);
    return { ok: true };
  });

  app.delete<Id>('/rooms/:id', async (request) => {
    await requireOwner(request.params.id, request.userId);
    await closeRoom(request.params.id);
    return { ok: true };
  });

  app.post<Id>('/rooms/:id/voice', async (request) => {
    const seat = await seatOf(request.params.id, request.userId);
    return voiceGrant(request.params.id, request.userId, seat.name, seat.muted);
  });

  app.post<Id>('/rooms/:id/messages', async (request) => {
    const seat = await seatOf(request.params.id, request.userId);
    const { body } = z.object({ body: z.string().trim().min(1).max(LIMITS.message) }).parse(request.body);
    return post(request.params.id, { id: request.userId, name: seat.name }, body);
  });

  /** Odadan gizli beğeni. Karşı taraf yalnızca karşılıklıysa öğrenir. */
  app.post<Member>('/rooms/:id/members/:userId/like', async (request) => {
    await seatOf(request.params.id, request.userId);
    if (request.params.userId !== request.userId) await seatOf(request.params.id, request.params.userId).catch(() => {
      throw new HttpError(404, 'Bu kişi masadan kalkmış.');
    });
    return recordSwipe(request.userId, request.params.userId, 'like', { source: 'room', roomId: request.params.id });
  });

  app.post<Member>('/rooms/:id/requests/:userId', async (request) => {
    const { id, userId } = request.params;
    const { accept } = z.object({ accept: z.boolean() }).parse(request.body);
    await requireOwner(id, request.userId);
    const updated = await one(
      pool, `update room_members set status = $3, approved = $4 where room_id = $1 and user_id = $2 and status = 'pending' returning user_id`,
      [id, userId, accept ? 'approved' : 'denied', accept]);
    if (!updated) throw new HttpError(404, 'Bu istek geri çekilmiş.');
    const room = await one<{ title: string }>(pool, 'select title from rooms where id = $1', [id]);
    // Kabul edilen kişi sandalyeye kendisi oturur; o sırada başka bir yerde olabilir.
    if (accept) {
      hub.send(userId, { type: 'room_accepted', roomId: id, title: room!.title });
      notices.seatReady(userId, id, room!.title);
    } else hub.send(userId, { type: 'room_left', roomId: id, reason: 'denied' });
    await announce(id, [request.userId]);
    return { ok: true };
  });

  app.post<Member>('/rooms/:id/members/:userId/mute', async (request) => {
    const { id, userId } = request.params;
    const { muted } = z.object({ muted: z.boolean() }).parse(request.body);
    await requireOwner(id, request.userId);
    if (userId === request.userId) throw new HttpError(400, 'Kendi mikrofonunu alttaki düğmeden kapat.');
    const updated = await one(
      pool, `update room_members set muted = $3 where room_id = $1 and user_id = $2 and status = 'in' returning user_id`, [id, userId, muted]);
    if (!updated) throw new HttpError(404, 'Bu kişi masadan kalkmış.');
    await voice.setMuted(id, userId, muted);
    await announce(id);
    return { ok: true };
  });

  app.delete<Member>('/rooms/:id/members/:userId', async (request) => {
    await requireOwner(request.params.id, request.userId);
    if (request.params.userId === request.userId) throw new HttpError(400, 'Kendini çıkaramazsın, odayı kapatabilirsin.');
    await leaveRoom(request.params.id, request.params.userId, 'removed');
    return { ok: true };
  });
}

/** Süresi dolan odaları kapatır, bağlantısı kopanları süre sonunda masadan kaldırır. */
export async function startRoomKeeper(onError: (error: unknown) => void): Promise<() => void> {
  const timers = new Map<string, NodeJS.Timeout>();
  const offline = (userId: string) => {
    clearTimeout(timers.get(userId));
    timers.set(userId, setTimeout(() => {
      timers.delete(userId);
      if (!hub.isOnline(userId)) leaveCurrentRoom(userId).catch(onError);
    }, ROOM_RULES.disconnectGraceSeconds * 1000));
  };
  hub.onPresence({
    offline,
    online: (userId) => {
      clearTimeout(timers.get(userId));
      timers.delete(userId);
    },
  });
  // Sunucu yeniden başladıysa masadakiler yeniden bağlanana kadar "kopuk" sayılır.
  // Hiç oturumu olmayanlar deneme verisindeki kişilerdir, onlar yerinde kalır.
  for (const m of await rows<{ user_id: string }>(
    pool, `select user_id from room_members rm where status = 'in' and exists (select 1 from sessions s where s.user_id = rm.user_id)`)) offline(m.user_id);

  const closeExpired = async () => {
    for (const r of await rows<{ id: string }>(pool, 'select id from rooms where closed_at is null and closes_at <= now()')) await closeRoom(r.id);
  };
  await closeExpired();
  const sweep = setInterval(() => closeExpired().catch(onError), 5_000);
  return () => {
    clearInterval(sweep);
    for (const t of timers.values()) clearTimeout(t);
  };
}
