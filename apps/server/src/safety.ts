import type { FastifyInstance } from 'fastify';
import { LIMITS, REPORT_REASONS, type ReportReason } from '@wimble/shared';
import { z } from 'zod';
import { one, pool, rows } from './db.ts';
import { HttpError } from './errors.ts';
import { hub } from './hub.ts';
import { notices } from './notices.ts';
import { endMatch } from './matches.ts';
import { closeOwnRoom, closePairTable, leaveCurrentRoom, separate, withdrawRequests } from './rooms.ts';

export const reasonId = z.enum(REPORT_REASONS.map((r) => r.id) as [ReportReason, ...ReportReason[]]);
export type Evidence = { where: 'chat' | 'room'; who: 'reporter' | 'reported' | 'other'; name: string; body: string; at: string };

async function block(blockerId: string, blockedId: string) {
  if (blockerId === blockedId) throw new HttpError(400, 'Kendini engelleyemezsin.');
  if (!(await one(pool, 'select 1 from users where id = $1', [blockedId]))) throw new HttpError(404, 'Bu profile artık ulaşılamıyor.');
  await pool.query('insert into blocks (blocker_id, blocked_id) values ($1, $2) on conflict do nothing', [blockerId, blockedId]);
  const match = await one<{ id: string }>(
    pool, 'select id from matches where a = least($1::uuid, $2::uuid) and b = greatest($1::uuid, $2::uuid) and ended_at is null', [blockerId, blockedId]);
  if (match) await endMatch(match.id, blockerId);
  await separate(blockerId, blockedId);
  await withdrawRequests(blockerId, blockedId);
  await withdrawRequests(blockedId, blockerId);
}

/** Son yazışmaların kopyası. Eşleşme ya da hesap sonradan silinse de inceleyen kişi ne olduğunu görür. */
async function collect(reporterId: string, reportedId: string, roomId: string | null): Promise<Evidence[]> {
  const chat = await rows<Evidence>(
    pool,
    `select 'chat' as where, case when x.sender_id = $1 then 'reporter' else 'reported' end as who, u.name, x.body, x.created_at as at
     from messages x join matches m on m.id = x.match_id join users u on u.id = x.sender_id
     where m.a = least($1::uuid, $2::uuid) and m.b = greatest($1::uuid, $2::uuid) order by x.id desc limit 100`, [reporterId, reportedId]);
  // Şikâyet eden o masada oturmuş olmalı ve yalnızca oturduktan sonrası alınır.
  const room = roomId ? await rows<Evidence>(
    pool,
    `select 'room' as where, case x.sender_id when $1 then 'reporter' when $2 then 'reported' else 'other' end as who, x.sender_name as name, x.body, x.created_at as at
     from room_messages x join room_members rm on rm.room_id = x.room_id and rm.user_id = $1 and x.created_at >= rm.joined_at
     where x.room_id = $3 and x.sender_id is not null order by x.id desc limit 100`, [reporterId, reportedId, roomId]) : [];
  return [...chat.reverse(), ...room.reverse()];
}

export async function closeAccount(userId: string, rule: ReportReason): Promise<void> {
  // Zaten kapalıysa ilk neden ve itiraz hakkı olduğu gibi kalır.
  if (!(await one(pool, 'update users set closed_at = now(), closed_reason = $2 where id = $1 and closed_at is null returning id', [userId, rule]))) return;
  await closeOwnRoom(userId);
  await leaveCurrentRoom(userId);
  await withdrawRequests(userId);
  // Eşleşmeler hesap geri açılırsa diye durur, karşı taraftan ise hemen kalkar.
  const partners = await rows<{ id: string; other: string }>(
    pool, 'select id, case when a = $1 then b else a end as other from matches where (a = $1 or b = $1) and ended_at is null', [userId]);
  for (const m of partners) {
    await closePairTable(m.id);
    hub.send(m.other, { type: 'unmatch', matchId: m.id });
  }
  hub.send(userId, { type: 'me' });
}
export async function reopenAccount(userId: string): Promise<void> {
  await pool.query('update users set closed_at = null, closed_reason = null where id = $1', [userId]);
  hub.send(userId, { type: 'me' });
  notices.reopened(userId);
}

/** Hesabı kapatılmış kişi de ulaşabilsin diye ayrı durur. */
export function appealRoutes(app: FastifyInstance) {
  app.post('/me/appeal', async (request) => {
    const { body } = z.object({ body: z.string().trim().max(LIMITS.appeal).default('') }).parse(request.body);
    const saved = await one(
      pool,
      `insert into appeals (user_id, body) select u.id, $2 from users u where u.id = $1 and u.closed_at is not null
         and not exists (select 1 from appeals a where a.user_id = u.id and a.created_at > u.closed_at) returning id`, [request.userId, body]);
    if (!saved) throw new HttpError(409, 'İtirazın zaten bize ulaştı.');
    return { ok: true };
  });
}

export function safetyRoutes(app: FastifyInstance) {
  app.post('/blocks', async (request) => {
    await block(request.userId, z.object({ userId: z.uuid() }).parse(request.body).userId);
    return { ok: true };
  });

  /** Şikâyet edilen kişi aynı anda engellenir. */
  app.post('/reports', async (request) => {
    const body = z.object({
      userId: z.uuid(),
      reason: reasonId,
      note: z.string().trim().max(500).default(''),
      roomId: z.uuid().nullish(),
    }).parse(request.body);
    const evidence = await collect(request.userId, body.userId, body.roomId ?? null);
    await block(request.userId, body.userId);
    await pool.query(
      `insert into reports (reporter_id, reported_id, reason, note, room_id, evidence)
       values ($1, $2, $3, $4, (select id from rooms where id = $5), $6)`,
      [request.userId, body.userId, body.reason, body.note, body.roomId ?? null, JSON.stringify(evidence)]);
    return { ok: true };
  });
}
