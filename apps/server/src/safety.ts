import type { FastifyInstance } from 'fastify';
import { REPORT_REASONS, type ReportReason } from '@wimble/shared';
import { z } from 'zod';
import { one, pool } from './db.ts';
import { HttpError } from './errors.ts';
import { removeMatch } from './matches.ts';
import { separate } from './rooms.ts';

async function block(blockerId: string, blockedId: string) {
  if (blockerId === blockedId) throw new HttpError(400, 'Kendini engelleyemezsin.');
  if (!(await one(pool, 'select 1 from users where id = $1', [blockedId]))) throw new HttpError(404, 'Bu profile artık ulaşılamıyor.');
  await pool.query('insert into blocks (blocker_id, blocked_id) values ($1, $2) on conflict do nothing', [blockerId, blockedId]);
  const match = await one<{ id: string }>(
    pool, 'select id from matches where a = least($1::uuid, $2::uuid) and b = greatest($1::uuid, $2::uuid)', [blockerId, blockedId]);
  if (match) await removeMatch(match.id, blockerId);
  await separate(blockerId, blockedId);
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
      reason: z.enum(REPORT_REASONS.map((r) => r.id) as [ReportReason, ...ReportReason[]]),
      note: z.string().trim().max(500).default(''),
      roomId: z.uuid().nullish(),
    }).parse(request.body);
    await block(request.userId, body.userId);
    await pool.query(
      `insert into reports (reporter_id, reported_id, reason, note, room_id)
       values ($1, $2, $3, $4, (select id from rooms where id = $5))`,
      [request.userId, body.userId, body.reason, body.note, body.roomId ?? null]);
    return { ok: true };
  });
}
