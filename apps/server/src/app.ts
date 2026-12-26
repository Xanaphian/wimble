import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { authRoutes, forgetSignIns, requireUser, sessionKey, userIdForToken, type SendCode } from './auth.ts';
import { config, isProduction } from './config.ts';
import { one, pool } from './db.ts';
import { HttpError } from './errors.ts';
import { identityRoutes, passkeySetupRoutes, type ProviderKeys } from './identity.ts';
import { hub } from './hub.ts';
import { introFiles, introRoutes } from './intro.ts';
import { adminRoutes } from './admin.ts';
import { likeRoutes } from './likes.ts';
import { noticeRoutes } from './notices.ts';
import { forgetOldMatches, matchRoutes } from './matches.ts';
import { profileRoutes } from './profiles.ts';
import { startRanker } from './ranking.ts';
import { forgetRejectedPhotos } from './review.ts';
import { roomRoutes, startRoomKeeper } from './rooms.ts';
import { appealRoutes, safetyRoutes } from './safety.ts';
import { claimRoutes, selfieRoutes } from './verify.ts';
import { voiceWebhook } from './voice.ts';

export async function buildApp(options: { sendCode: SendCode; revealCode: boolean; testPurchases?: boolean; logger?: boolean; rateLimit?: number; authRateLimit?: number; keys?: ProviderKeys; /** Süpürme ve sıralama işleri. `off`: hiç çalışmaz (hız ölçümü). `wait`: sunucu ilk turun bitmesini bekler (testler). */ background?: 'off' | 'wait' }) {
  const app = Fastify({ logger: options.logger ?? false, trustProxy: config.trustProxy });

  app.setErrorHandler((error: Error & { statusCode?: number; code?: string }, request, reply) => {
    if (error instanceof HttpError) return reply.code(error.statusCode).send({ error: error.message });
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      // Kendi yazdığımız iletiler Türkçe; kütüphanenin İngilizce iletileri kullanıcıya gitmez.
      const own = issue && /[.!]$/.test(issue.message) ? issue.message : 'Bilgileri kontrol edip yeniden dene.';
      return reply.code(400).send({ error: own });
    }
    if (error.code === '22P02') return reply.code(404).send({ error: 'Aradığın şey bulunamadı.' });
    // Metne karışan boş karakteri (\0) veritabanı saklayamaz.
    if (error.code === '22021' || error.code === '22P05') return reply.code(400).send({ error: 'Metinde kullanılamayan bir karakter var.' });
    if (error.statusCode === 429) return reply.code(429).send({ error: 'Çok hızlı gidiyorsun. Biraz bekleyip yeniden dene.' });
    if (error.statusCode === 413) return reply.code(413).send({ error: 'Fotoğraf çok büyük. 10 MB altında bir dosya seç.' });
    if (error.statusCode && error.statusCode < 500) return reply.code(error.statusCode).send({ error: 'İstek anlaşılamadı.' });
    request.log.error(error);
    return reply.code(500).send({ error: 'Bir şey ters gitti. Birazdan yeniden dene.' });
  });

  app.addHook('onRequest', async (_request, reply) => {
    // Yüklenen dosya başka bir tür gibi açılmasın, sayfalarımız başka bir sitenin içine gömülmesin, adresleri başka siteye gitmesin.
    reply.headers({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });
  });
  await app.register(cors, {
    origin: config.corsOrigins.length ? config.corsOrigins : !isProduction,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  });
  await app.register(rateLimit, { max: options.rateLimit ?? 300, timeWindow: '1 minute' });
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
  // Tarayıcı formları (SMS'teki bağlantının sayfası) boş gövdeyle gelir.
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_request, _body, done) => done(null, null));
  await app.register(websocket, { options: { maxPayload: 4096 } });

  app.get('/health', async () => {
    await pool.query('select 1');
    return { ok: true };
  });

  app.get<{ Params: { file: string } }>('/photos/:file', async (request, reply) => {
    const { file } = request.params;
    if (!/^[\w-]+(\.h\d{1,3})?\.jpg$/.test(file)) throw new HttpError(404, 'Fotoğraf bulunamadı.');
    const path = join(config.uploadDir, file);
    if (!(await stat(path).catch(() => null))) throw new HttpError(404, 'Fotoğraf bulunamadı.');
    // Silinen ya da kaldırılan fotoğraf ara sunucularda kalmasın diye "public" değil.
    return reply.type('image/jpeg').header('cache-control', 'private, max-age=86400, immutable').send(createReadStream(path));
  });

  // Anahtar adres satırında (ve sunucu kayıtlarında) görünmesin diye ilk ileti olarak gelir.
  // 4001 istemcide oturumu kapatır; bu yüzden yalnızca anahtar gerçekten geçersizse gönderilir.
  app.get('/live', { websocket: true }, (socket) => {
    const timeout = setTimeout(() => socket.close(4008, 'no token'), 10_000);
    socket.once('message', async (raw) => {
      clearTimeout(timeout);
      const token = raw.toString();
      let userId: string | null;
      try {
        userId = await userIdForToken(token);
      } catch (error) {
        app.log.error(error);
        return socket.close(1011, 'try again');
      }
      if (socket.readyState !== socket.OPEN) return;
      if (!userId) return socket.close(4001, 'bad token');
      hub.add(userId, socket, sessionKey(token));
      // Yalnızca odalarda ya da mesajlarda vakit geçiren kişi de etkin sayılsın.
      pool.query('update users set last_active_at = now() where id = $1', [userId]).catch((error) => app.log.error(error));
      socket.send(JSON.stringify({ type: 'ready' }));
    });
    // Sessizce kopan bağlantıları (tünel, uçak modu) fark etmek için.
    let alive = true;
    socket.on('pong', () => (alive = true));
    const ping = setInterval(() => {
      if (!alive) return socket.terminate();
      alive = false;
      socket.ping();
    }, 30_000);
    socket.on('close', () => {
      clearInterval(ping);
      clearTimeout(timeout);
    });
  });

  authRoutes(app, options);
  identityRoutes(app, options);
  voiceWebhook(app);
  claimRoutes(app);
  introFiles(app);
  adminRoutes(app);

  await app.register(async (secured) => {
    secured.addHook('preHandler', requireUser);
    profileRoutes(secured, options);
    selfieRoutes(secured);
    introRoutes(secured);
    appealRoutes(secured);
    passkeySetupRoutes(secured);
    noticeRoutes(secured);
    await secured.register(async (complete) => {
      complete.addHook('preHandler', async (request) => {
        if (!(await one(pool, 'select 1 from users where id = $1 and onboarded', [request.userId]))) {
          throw new HttpError(403, 'Önce profilini tamamla.');
        }
      });
      matchRoutes(complete);
      likeRoutes(complete);
      roomRoutes(complete);
      safetyRoutes(complete);
    });
  });

  if (options.background === 'off') return app;
  const stopKeeper = await startRoomKeeper((error) => app.log.error(error));
  const forget = () => Promise.all([forgetOldMatches(), forgetSignIns(), forgetRejectedPhotos()]).catch((error) => app.log.error(error));
  await forget();
  // Beklenmez: kalabalıkta ilk tur dakikalar sürer, sunucu o sırada kapalı kalmasın.
  const ranker = startRanker((error) => app.log.error(error));
  if (options.background === 'wait') await ranker.ready;
  const janitor = setInterval(forget, 3_600_000);
  app.addHook('onClose', async () => {
    clearInterval(janitor);
    stopKeeper();
    ranker.stop();
  });
  return app;
}
