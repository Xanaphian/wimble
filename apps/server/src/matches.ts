import type { FastifyInstance } from 'fastify';
import { ageFrom, LIMITS, type MatchSummary, type Message, type SwipeKind, type SwipeResult } from '@wimble/shared';
import { z } from 'zod';
import { one, pool, rows, transaction } from './db.ts';
import { HttpError } from './errors.ts';
import { hub } from './hub.ts';
import { loadCandidate, photoUrl, superLikesLeft } from './profiles.ts';

type MessageRow = { id: number; match_id: string; sender_id: string; body: string; created_at: Date; read_at: Date | null };
const toMessage = (m: MessageRow): Message => ({
  id: m.id, matchId: m.match_id, senderId: m.sender_id, body: m.body,
  createdAt: m.created_at.toISOString(), readAt: m.read_at?.toISOString() ?? null,
});

export async function loadMatches(viewerId: string, matchId: string | null = null): Promise<MatchSummary[]> {
  type Row = {
    id: string; created_at: Date; source: 'swipe' | 'room'; room_title: string | null;
    person_id: string; name: string; birthdate: string; file: string | null; unread: number;
    last: (Omit<MessageRow, 'created_at' | 'read_at'> & { created_at: string; read_at: string | null }) | null;
  };
  const list = await rows<Row>(
    pool,
    `select m.id, m.created_at, m.source, r.title as room_title, u.id as person_id, u.name, u.birthdate,
       (select file from photos p where p.user_id = u.id order by position limit 1) as file,
       (select count(*) from messages x where x.match_id = m.id and x.sender_id <> $1 and x.read_at is null) as unread,
       (select row_to_json(x) from messages x where x.match_id = m.id order by x.id desc limit 1) as last
     from matches m
     join users u on u.id = case when m.a = $1 then m.b else m.a end
     left join rooms r on r.id = m.room_id
     where (m.a = $1 or m.b = $1) and ($2::uuid is null or m.id = $2)`,
    [viewerId, matchId]);
  return list
    .map((r): MatchSummary => ({
      id: r.id, createdAt: r.created_at.toISOString(), source: r.source, roomTitle: r.room_title,
      person: { id: r.person_id, name: r.name, age: ageFrom(r.birthdate), photo: r.file && photoUrl(r.file) },
      lastMessage: r.last && toMessage({ ...r.last, created_at: new Date(r.last.created_at), read_at: r.last.read_at ? new Date(r.last.read_at) : null }),
      unread: r.unread,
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
    if (await one(db, 'select 1 from matches where a = least($1::uuid, $2::uuid) and b = greatest($1::uuid, $2::uuid)', [fromId, toId])) return null;
    if (kind === 'super' && (await superLikesLeft(db, fromId)) === 0) {
      throw new HttpError(429, 'Bugünkü süper beğenilerin bitti. Yarın yenilenir.');
    }
    await db.query(
      `insert into swipes (from_id, to_id, kind, source, room_id) values ($1, $2, $3, $4, $5)
       on conflict (from_id, to_id) do update set kind = excluded.kind, source = excluded.source, room_id = excluded.room_id, created_at = now()`,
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
    if (theirs) hub.send(toId, { type: 'match', match: theirs });
  }
  return { match, superLikesLeft: await superLikesLeft(pool, fromId) };
}

async function partnerOf(matchId: string, userId: string): Promise<string> {
  const match = await one<{ other: string }>(
    pool, 'select case when a = $2 then b else a end as other from matches where id = $1 and (a = $2 or b = $2)', [matchId, userId]);
  if (!match) throw new HttpError(404, 'Bu eşleşme artık yok.');
  return match.other;
}

export async function removeMatch(matchId: string, userId: string): Promise<void> {
  const partner = await partnerOf(matchId, userId);
  await pool.query('delete from matches where id = $1', [matchId]);
  hub.send([userId, partner], { type: 'unmatch', matchId });
}

export function matchRoutes(app: FastifyInstance) {
  type Id = { Params: { id: string } };

  app.post('/swipes', async (request) => {
    const body = z.object({ userId: z.uuid(), kind: z.enum(['like', 'pass', 'super']) }).parse(request.body);
    return recordSwipe(request.userId, body.userId, body.kind, { source: 'swipe' });
  });

  app.post('/swipes/undo', async (request) => {
    const undone = await one<{ to_id: string }>(
      pool,
      `delete from swipes s using (
         select from_id, to_id from swipes where from_id = $1 and source = 'swipe' order by created_at desc limit 1
       ) last
       where s.from_id = last.from_id and s.to_id = last.to_id
         and not exists (select 1 from matches where a = least(s.from_id, s.to_id) and b = greatest(s.from_id, s.to_id))
       returning s.to_id`,
      [request.userId]);
    if (!undone) throw new HttpError(409, 'Geri alınacak bir kaydırma yok.');
    return {
      person: await loadCandidate(request.userId, undone.to_id),
      superLikesLeft: await superLikesLeft(pool, request.userId),
    };
  });

  app.get('/matches', (request) => loadMatches(request.userId));

  app.delete<Id>('/matches/:id', async (request) => {
    await removeMatch(request.params.id, request.userId);
    return { ok: true };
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
    const partner = await partnerOf(request.params.id, request.userId);
    const body = z.object({ body: z.string().trim().min(1).max(LIMITS.message) }).parse(request.body);
    const message = toMessage((await one<MessageRow>(
      pool, 'insert into messages (match_id, sender_id, body) values ($1, $2, $3) returning *',
      [request.params.id, request.userId, body.body]))!);
    hub.send([partner, request.userId], { type: 'message', message });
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
