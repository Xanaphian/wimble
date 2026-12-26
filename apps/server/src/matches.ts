import type { FastifyInstance } from 'fastify';
import { ageFrom, EVIDENCE_DAYS, FAREWELLS, LIMITS, type DistrictId, type EndedMatch, type FarewellId, type MatchSummary, type Message, type SwipeKind, type SwipeResult } from '@wimble/shared';
import { z } from 'zod';
import { one, pool, rows, transaction, type Db } from './db.ts';
import { HttpError } from './errors.ts';
import { hub } from './hub.ts';
import { notices } from './notices.ts';
import { closePairTable, openPairTable } from './rooms.ts';
import { loadCandidate, photoUrl, superLikesLeft } from './profiles.ts';
import { couldMeet } from './ranking.ts';

type MessageRow = { id: number; match_id: string; sender_id: string; body: string; created_at: Date; read_at: Date | null };
const toMessage = (m: MessageRow): Message => ({
  id: m.id, matchId: m.match_id, senderId: m.sender_id, body: m.body,
  createdAt: m.created_at.toISOString(), readAt: m.read_at?.toISOString() ?? null,
});

export async function loadMatches(viewerId: string, matchId: string | null = null): Promise<MatchSummary[]> {
  type Row = {
    id: string; created_at: Date; source: 'swipe' | 'room'; room_title: string | null;
    person_id: string; name: string; birthdate: string; file: string | null; district: DistrictId; unread: number;
    farewell: boolean; table_id: string | null; table_waiting: boolean;
    last: (Omit<MessageRow, 'created_at' | 'read_at'> & { created_at: string; read_at: string | null }) | null;
  };
  const list = await rows<Row>(
    pool,
    `select m.id, m.created_at, m.source, r.title as room_title, u.id as person_id, u.name, u.birthdate, u.district,
       (select file from photos p where p.user_id = u.id and p.shown order by position limit 1) as file,
       (select count(*) from messages x where x.match_id = m.id and x.sender_id <> $1 and x.read_at is null) as unread,
       (select row_to_json(x) from messages x where x.match_id = m.id order by x.id desc limit 1) as last,
       m.farewell_by is not null as farewell, t.id as table_id,
       exists (select 1 from room_members s where s.room_id = t.id and s.user_id = u.id and s.status = 'in') as table_waiting
     from matches m
     join users u on u.id = case when m.a = $1 then m.b else m.a end
     left join rooms r on r.id = m.room_id
     left join rooms t on t.match_id = m.id and t.closed_at is null and t.closes_at > now()
     -- Vedalaşan için sohbet biter, karşı taraf vedayı okuyabilsin diye onda bir süre durur.
     where (m.a = $1 or m.b = $1) and m.ended_at is null and m.farewell_by is distinct from $1 and not is_blocked(m.a, m.b) and ($2::uuid is null or m.id = $2)`,
    [viewerId, matchId]);
  return list
    .map((r): MatchSummary => ({
      id: r.id, createdAt: r.created_at.toISOString(), source: r.source, roomTitle: r.room_title,
      person: { id: r.person_id, name: r.name, age: ageFrom(r.birthdate), photo: r.file && photoUrl(r.file), district: r.district },
      lastMessage: r.last && toMessage({ ...r.last, created_at: new Date(r.last.created_at), read_at: r.last.read_at ? new Date(r.last.read_at) : null }),
      unread: r.unread, farewell: r.farewell,
      table: r.table_id ? { roomId: r.table_id, waiting: r.table_waiting } : null,
    }))
    .sort((x, y) => (y.lastMessage?.createdAt ?? y.createdAt).localeCompare(x.lastMessage?.createdAt ?? x.createdAt));
}

/** Beğeniyi kaydeder; karşılıklıysa eşleşmeyi kurar ve iki tarafa haber verir. */
export async function recordSwipe(
  fromId: string, toId: string, kind: SwipeKind, origin: { source: 'swipe' } | { source: 'room'; roomId: string },
): Promise<SwipeResult> {
  if (fromId === toId) throw new HttpError(400, 'Kendini beğenemezsin.');
  const roomId = origin.source === 'room' ? origin.roomId : null;
  const matchId = await transaction(async (db) => {
    // İki kişi birbirini aynı anda beğenirse eşleşme kaçmasın diye çift kilitlenir.
    await db.query('select pg_advisory_xact_lock(hashtextextended(least($1, $2) || greatest($1, $2), 0))', [fromId, toId]);
    await db.query('select 1 from users where id = $1 for update', [fromId]);
    const target = await one(db, 'select 1 from users where id = $2::uuid and onboarded and not is_blocked($1::uuid, $2::uuid)', [fromId, toId]);
    if (!target) throw new HttpError(404, 'Bu profile artık ulaşılamıyor.');
    if (await one(db, 'select 1 from matches where a = least($1::uuid, $2::uuid) and b = greatest($1::uuid, $2::uuid) and ended_at is null', [fromId, toId])) return null;
    const mine = await one<{ kind: SwipeKind }>(db, 'select kind from swipes where from_id = $1 and to_id = $2', [fromId, toId]);
    // Yanıtı kaybolan istek yinelenirse ikinci bir hak aranmaz.
    if (kind === 'super' && mine?.kind !== 'super' && (await superLikesLeft(db, fromId)) === 0) {
      throw new HttpError(429, 'Bugünkü süper beğenilerin bitti. Yarın yenilenir.');
    }
    // Açık beğeni gizlisine, süper beğeni sıradan beğeniye düşmez: yoksa süper hakkı geri gelir, beğeni Beğenenler'den kaybolurdu.
    await db.query(
      `insert into swipes (from_id, to_id, kind, source, room_id) values ($1, $2, $3, $4, $5)
       on conflict (from_id, to_id) do update set kind = excluded.kind, source = excluded.source, room_id = excluded.room_id, created_at = now()
       where swipes.kind = 'pass' or excluded.kind = 'pass' or (excluded.source = 'swipe' and swipes.kind <> 'super')`,
      [fromId, toId, kind, origin.source, roomId]);
    if (kind === 'pass') return null;
    const mutual = await one(db, `select 1 from swipes where from_id = $2 and to_id = $1 and kind <> 'pass'`, [fromId, toId]);
    if (!mutual) return null;
    const match = await one<{ id: string }>(
      db, 'insert into matches (a, b, source, room_id) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), $3, $4) returning id',
      [fromId, toId, origin.source, roomId]);
    return match!.id;
  });

  let match: MatchSummary | null = null;
  if (matchId) {
    match = (await loadMatches(fromId, matchId))[0] ?? null;
    if (match) hub.send(fromId, { type: 'match', match });
    const theirs = (await loadMatches(toId, matchId))[0];
    if (theirs) {
      hub.send(toId, { type: 'match', match: theirs });
      notices.match(toId, matchId, theirs.person.name);
    }
  }
  // Kimden geldiği yazılmaz. Odadan gizlice beğenen ise hiç haber verilmeyen beğenidir.
  if (!match && kind !== 'pass' && origin.source === 'swipe') hub.send(toId, { type: 'liked' });
  return { match, superLikesLeft: await superLikesLeft(pool, fromId) };
}

/** `talk`: yazmak ya da konuşmak için. Vedalaşılan sohbet okunur ama sürmez. */
async function partnerOf(matchId: string, userId: string, talk = false): Promise<string> {
  const match = await one<{ other: string; farewell_by: string | null }>(
    pool,
    `select case when a = $2 then b else a end as other, farewell_by from matches
     where id = $1 and (a = $2 or b = $2) and ended_at is null and farewell_by is distinct from $2 and not is_blocked(a, b)`, [matchId, userId]);
  if (!match) throw new HttpError(404, 'Bu eşleşme artık yok.');
  if (talk && match.farewell_by) throw new HttpError(409, 'Bu sohbet nazikçe kapandı.');
  return match.other;
}

/**
 * Bitiren kişinin beğenisi geri çekilir. Yoksa karşı taraf yeniden beğendiği an, bitirene
 * sorulmadan yeni bir eşleşme kurulurdu.
 */
const withdrawLike = (db: Db, matchId: string, byId: string) => db.query(
  `update swipes s set kind = 'pass' from matches m
   where m.id = $1 and s.from_id = $2 and s.to_id = case when m.a = $2 then m.b else m.a end`, [matchId, byId]);

/** Eşleşmeyi iki taraftan da kaldırır. Kayıt, şikâyet edilebilsin diye bir süre daha durur. */
export async function endMatch(matchId: string, byId: string): Promise<void> {
  await withdrawLike(pool, matchId, byId);
  await closePairTable(matchId);
  const ended = await one<{ a: string; b: string }>(
    pool, 'update matches set ended_at = now() where id = $1 and ended_at is null returning a, b', [matchId]);
  if (ended) hub.send([ended.a, ended.b], { type: 'unmatch', matchId });
}

/** Süresi dolan kayıtları siler. */
export async function forgetOldMatches(): Promise<void> {
  await pool.query(`update matches set ended_at = farewell_at where ended_at is null and farewell_at < now() - interval '7 days'`);
  await pool.query('delete from matches where ended_at < now() - make_interval(days => $1)', [EVIDENCE_DAYS]);
  await pool.query(`delete from photo_claims where resolved_at < now() - make_interval(days => $1)`, [EVIDENCE_DAYS]);
  await pool.query(`update reports set evidence = '[]' where resolved_at < now() - interval '180 days' and evidence <> '[]'`);
}

export function matchRoutes(app: FastifyInstance) {
  type Id = { Params: { id: string } };

  app.post('/swipes', async (request) => {
    const body = z.object({ userId: z.uuid(), kind: z.enum(['like', 'pass', 'super']) }).parse(request.body);
    return recordSwipe(request.userId, body.userId, body.kind, { source: 'swipe' });
  });

  /** `userId` verilirse yalnızca son kaydırılan o kişiyse geri alır; araya Beğenenler'den bir yanıt girmiş olabilir. */
  app.post('/swipes/undo', async (request) => {
    const { userId } = z.object({ userId: z.uuid().optional() }).parse(request.body ?? {});
    const undone = await one<{ to_id: string }>(
      pool,
      `delete from swipes s using (
         select from_id, to_id from swipes where from_id = $1 and source = 'swipe' order by created_at desc limit 1
       ) last
       where s.from_id = last.from_id and s.to_id = last.to_id and ($2::uuid is null or s.to_id = $2)
         -- Biten eşleşme de sayılır: ayrılık geri alınarak karşı tarafın eski beğenisiyle yeniden eşleşilemez.
         and not exists (select 1 from matches where a = least(s.from_id, s.to_id) and b = greatest(s.from_id, s.to_id))
       returning s.to_id`,
      [request.userId, userId ?? null]);
    if (!undone) throw new HttpError(409, 'Geri alınacak bir kaydırma yok.');
    return {
      // Kimliği başka yerden (oda listesi, biten sohbet) bilinen birinin profili geçip geri alarak açılamaz.
      person: await couldMeet(request.userId, undone.to_id) ? await loadCandidate(request.userId, undone.to_id) : null,
      superLikesLeft: await superLikesLeft(pool, request.userId),
    };
  });

  app.get('/matches', (request) => loadMatches(request.userId));

  /** Son 30 günde biten sohbetler: buradan şikâyet edilebilir. */
  app.get('/matches/ended', async (request): Promise<EndedMatch[]> => {
    const list = await rows<{ id: string; ended_at: Date; person_id: string; name: string; file: string | null; reported: boolean }>(
      pool,
      `select m.id, coalesce(m.ended_at, m.farewell_at) as ended_at, u.id as person_id, u.name,
         -- Kim olduğunu hatırlatmaya yeter; ayrıldıktan sonra eklediği fotoğraflar gösterilmez.
         (select file from photos p where p.user_id = u.id and p.shown and p.created_at <= coalesce(m.ended_at, m.farewell_at) order by position limit 1) as file,
         exists (select 1 from reports r where r.reporter_id = $1 and r.reported_id = u.id) as reported
       from matches m join users u on u.id = case when m.a = $1 then m.b else m.a end
       where (m.a = $1 or m.b = $1) and (m.ended_at is not null or m.farewell_by = $1)
       order by 2 desc limit 100`, [request.userId]);
    return list.map((r) => ({
      id: r.id, endedAt: r.ended_at.toISOString(), person: { id: r.person_id, name: r.name, photo: r.file && photoUrl(r.file) }, reported: r.reported,
    }));
  });

  app.delete<Id>('/matches/:id', async (request) => {
    await partnerOf(request.params.id, request.userId);
    await endMatch(request.params.id, request.userId);
    return { ok: true };
  });

  app.post<Id>('/matches/:id/farewell', async (request) => {
    const { id } = z.object({ id: z.enum(FAREWELLS.map((f) => f.id) as [FarewellId, ...FarewellId[]]) }).parse(request.body);
    const matchId = request.params.id;
    const partner = await partnerOf(matchId, request.userId, true);
    const message = await transaction(async (db) => {
      const closed = await one(db, 'update matches set farewell_by = $2, farewell_at = now() where id = $1 and farewell_by is null returning id', [matchId, request.userId]);
      if (!closed) throw new HttpError(409, 'Bu sohbet nazikçe kapandı.');
      await withdrawLike(db, matchId, request.userId);
      return toMessage((await one<MessageRow>(
        db, 'insert into messages (match_id, sender_id, body) values ($1, $2, $3) returning *', [matchId, request.userId, FAREWELLS.find((f) => f.id === id)!.label]))!);
    });
    await closePairTable(matchId);
    hub.send(partner, { type: 'message', message });
    notices.message(partner, matchId);
    hub.send(request.userId, { type: 'unmatch', matchId });
    return { ok: true };
  });

  /** İki kişilik sesli masa açar ya da açık olana götürür. */
  app.post<Id>('/matches/:id/table', async (request) => {
    const partner = await partnerOf(request.params.id, request.userId, true);
    return { id: await openPairTable(request.params.id, request.userId, partner) };
  });

  app.get<Id & { Querystring: { before?: string } }>('/matches/:id/messages', async (request) => {
    await partnerOf(request.params.id, request.userId);
    const before = z.coerce.number().int().positive().optional().parse(request.query.before);
    const list = await rows<MessageRow>(
      pool, 'select * from messages where match_id = $1 and ($2::bigint is null or id < $2) order by id desc limit 50',
      [request.params.id, before ?? null]);
    return list.reverse().map(toMessage);
  });

  app.post<Id>('/matches/:id/messages', async (request) => {
    const partner = await partnerOf(request.params.id, request.userId, true);
    const body = z.object({ body: z.string().trim().min(1).max(LIMITS.message) }).parse(request.body);
    const message = toMessage((await one<MessageRow>(
      pool, 'insert into messages (match_id, sender_id, body) values ($1, $2, $3) returning *',
      [request.params.id, request.userId, body.body]))!);
    hub.send([partner, request.userId], { type: 'message', message });
    notices.message(partner, request.params.id);
    return message;
  });

  app.post<Id>('/matches/:id/read', async (request) => {
    const partner = await partnerOf(request.params.id, request.userId);
    const read = await rows<{ id: number }>(
      pool, 'update messages set read_at = now() where match_id = $1 and sender_id = $2 and read_at is null returning id',
      [request.params.id, partner]);
    if (read.length) {
      hub.send(partner, { type: 'read', matchId: request.params.id, upTo: Math.max(...read.map((r) => r.id)) });
    }
    return { ok: true };
  });
}
