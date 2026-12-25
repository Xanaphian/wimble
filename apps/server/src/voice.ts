import type { FastifyInstance } from 'fastify';
import { AccessToken, RoomServiceClient, TrackSource, WebhookReceiver } from 'livekit-server-sdk';
import type { VoiceGrant } from '@wimble/shared';
import { config } from './config.ts';
import { one, pool } from './db.ts';

const { url, apiKey, apiSecret } = config.livekit;
const service = new RoomServiceClient(url.replace(/^ws/, 'http'), apiKey, apiSecret);

// Susturulan kişi kamerasını da açamaz.
const permission = (muted: boolean) => ({
  canPublish: !muted,
  canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE],
  canSubscribe: true,
  canPublishData: false,
});

export async function voiceGrant(roomId: string, userId: string, name: string, muted: boolean): Promise<VoiceGrant> {
  const token = new AccessToken(apiKey, apiSecret, { identity: userId, name, ttl: 60 });
  token.addGrant({ room: roomId, roomJoin: true, ...permission(muted) });
  return { url, token: await token.toJwt() };
}

/**
 * Ses sunucusu ulaşılamıyorsa ya da kişi sese hiç bağlanmadıysa oda işlemi yine
 * tamamlanmalı, bu yüzden hatalar yalnızca kayda geçer.
 */
async function attempt(what: string, work: Promise<unknown>): Promise<void> {
  try {
    await work;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== 'not_found') console.warn(`ses sunucusu: ${what} yapılamadı`, (error as Error).message);
  }
}

export const voice = {
  remove: (roomId: string, userId: string) => attempt('çıkarma', service.removeParticipant(roomId, userId)),
  setMuted: (roomId: string, userId: string, muted: boolean) =>
    attempt('susturma', service.updateParticipant(roomId, userId, { permission: permission(muted) })),
  close: (roomId: string) => attempt('oda kapatma', service.deleteRoom(roomId)),
};

/**
 * Ses sunucusu her bağlantıyı bildirir. Masadan çıkarılan biri elinde kalan
 * anahtarla sese dönmeye çalışırsa burada yakalanıp atılır.
 */
export function voiceWebhook(app: FastifyInstance) {
  const receiver = new WebhookReceiver(apiKey, apiSecret);
  app.register(async (scope) => {
    scope.addContentTypeParser('application/webhook+json', { parseAs: 'string' }, (_req, body, done) => done(null, body));
    scope.post('/livekit/webhook', async (request, reply) => {
      let event;
      try {
        event = await receiver.receive(request.body as string, request.headers.authorization);
      } catch {
        return reply.code(401).send({ error: 'geçersiz imza' });
      }
      if (event.event === 'participant_joined' && event.room && event.participant) {
        const member = await one<{ muted: boolean }>(
          pool, `select muted from room_members where room_id::text = $1 and user_id::text = $2 and status = 'in'`,
          [event.room.name, event.participant.identity]);
        if (!member) await voice.remove(event.room.name, event.participant.identity);
        else if (member.muted) await voice.setMuted(event.room.name, event.participant.identity, true);
      }
      return { ok: true };
    });
  });
}
