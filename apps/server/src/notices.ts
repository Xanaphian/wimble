import type { FastifyInstance } from 'fastify';
import { NOTICE_KINDS, PAIR_TABLE, type NoticeKind, type NoticeSettings, type NoticeTarget } from '@wimble/shared';
import { z } from 'zod';
import { sessionOf } from './auth.ts';
import { one, pool, rows, transaction } from './db.ts';
import { RECEIPT_LIMIT, SEND_LIMIT, type PushGateway, type PushMessage } from './expo.ts';

/** Beğeniler tek tek değil, en çok bu kadar saatte bir toplu bildirilir. */
const LIKES_EVERY_HOURS = 3;
/** Beğeniler İstanbul saatiyle yalnızca bu saatler arasında bildirilir; gece gelenler sabaha kalır. */
const DAY = { from: 9, to: 23 };
const MINUTE = 60;

/** Kişinin kapatamadığı tek tür: kendi başvurusunun sonucu. */
type Kind = NoticeKind | 'account';
type Notice = { title: string; body: string; target: NoticeTarget; /** Aynı konunun eski bildiriminin yerine geçer. */ topic: string; /** Saniye. Bundan geç ulaşacaksa hiç gösterilmez. */ ttl: number };

let gateway: PushGateway | null = null;
let onError: (error: unknown) => void = () => {};
let messageDelay = 0;
/** Okunmasını beklediğimiz mesajlar. Aynı sohbette art arda gelenler tek bildirim olur. */
const waiting = new Map<string, NodeJS.Timeout>();
const lately = new Map<string, number>();

/** Aynı şey kısa sürede yinelenirse ikincisi bildirilmez. */
function firstIn(minutes: number, key: string): boolean {
  const now = Date.now();
  for (const [k, until] of lately) if (until <= now) lately.delete(k);
  if (lately.has(key)) return false;
  lately.set(key, now + minutes * 60_000);
  return true;
}

const forget = (token: string) => pool.query('delete from devices where token = $1', [token]);
const isGone = (result: { status: string; details?: { error?: string } }) => result.details?.error === 'DeviceNotRegistered';

async function deliver(messages: PushMessage[]) {
  for (let i = 0; i < messages.length; i += SEND_LIMIT) {
    const part = messages.slice(i, i + SEND_LIMIT);
    if (!gateway) return;
    const tickets = await gateway.send(part);
    for (const [n, ticket] of tickets.entries()) {
      const token = part[n]!.to;
      if (ticket.status === 'ok') await pool.query('insert into push_tickets (id, token) values ($1, $2) on conflict do nothing', [ticket.id, token]);
      else if (isGone(ticket)) await forget(token);
      else onError(new Error(`bildirim gitmedi: ${ticket.details?.error ?? ''} ${ticket.message ?? ''}`));
    }
  }
}

/** Kişinin açık oturumlu telefonlarına gidecek iletiler. Türü kapattıysa ya da hesabı kapalıysa boştur. */
async function addressed(userId: string, kind: Kind, make: (showText: boolean) => Notice): Promise<PushMessage[]> {
  const devices = await rows<{ token: string; push_text: boolean; unread: number }>(
    pool,
    `select d.token, u.push_text,
       (select count(distinct x.match_id) from messages x join matches m on m.id = x.match_id
        where (m.a = u.id or m.b = u.id) and x.sender_id <> u.id and x.read_at is null
          and m.ended_at is null and m.farewell_by is distinct from u.id and not is_blocked(m.a, m.b)) as unread
     from devices d join sessions s on s.token_hash = d.session join users u on u.id = s.user_id
     where u.id = $1 and s.expires_at > now() and u.closed_at is null and not $2 = any(u.push_off)`, [userId, kind]);
  return devices.map((device) => {
    const { title, body, target, topic, ttl } = make(device.push_text);
    const quiet = kind === 'like' || kind === 'account';
    return {
      to: device.token, title, body, data: target, channelId: kind, collapseId: topic, tag: topic, ttl,
      priority: quiet ? 'normal' : 'high', sound: quiet ? null : 'default', badge: device.unread,
    };
  });
}

/** İsteği yapan kişi bildirimin gitmesini beklemez. */
function tell(userId: string, kind: Kind, make: (showText: boolean) => Notice) {
  if (!gateway) return;
  addressed(userId, kind, make).then(deliver).catch(onError);
}

const nameOf = async (userId: string) => (await one<{ name: string }>(pool, 'select name from users where id = $1', [userId]))?.name;

export const notices = {
  /**
   * Biraz bekler: sohbet açıksa mesaj o sırada okunur ve bildirim hiç gitmez.
   * Okunmadıysa o ana kadar yazılanlar tek bildirim olur.
   */
  message(toId: string, matchId: string) {
    if (!gateway || waiting.has(matchId + toId)) return;
    waiting.set(matchId + toId, setTimeout(async () => {
      waiting.delete(matchId + toId);
      try {
        const chat = await one<{ name: string; body: string; n: number }>(
          pool,
          `select u.name, (array_agg(x.body order by x.id desc))[1] as body, count(*) as n
           from messages x join matches m on m.id = x.match_id join users u on u.id = x.sender_id
           where m.id = $1 and x.sender_id <> $2 and x.read_at is null and m.ended_at is null and not is_blocked(m.a, m.b) group by u.name`, [matchId, toId]);
        if (!chat) return;
        tell(toId, 'message', (showText) => ({
          title: chat.name, body: showText ? chat.body.slice(0, 200) : chat.n > 1 ? `${chat.n} yeni mesaj` : 'Sana yazdı',
          target: { to: 'chat', id: matchId }, topic: `message:${matchId}`, ttl: 24 * 60 * MINUTE,
        }));
      } catch (error) {
        onError(error);
      }
    }, messageDelay));
  },

  match(toId: string, matchId: string, name: string) {
    tell(toId, 'match', () => ({
      title: 'Yeni eşleşme', body: `${name} ile eşleştiniz`, target: { to: 'chat', id: matchId }, topic: `match:${matchId}`, ttl: 24 * 60 * MINUTE,
    }));
  },

  /** Eşleştiğin kişi iki kişilik masada bekliyor. Masa kapandıktan sonra gelmesinin anlamı yok. */
  pair(toId: string, matchId: string, name: string) {
    tell(toId, 'room', () => ({
      title: name, body: `Seninle sesli konuşmak istiyor, ${PAIR_TABLE.waitMinutes} dakika bekleyecek`,
      target: { to: 'chat', id: matchId }, topic: `pair:${matchId}`, ttl: PAIR_TABLE.waitMinutes * MINUTE,
    }));
  },

  /** Onaylı odaya oturmak isteyen biri var. İsteği geri çekip yineleyen, sahibini bildirime boğamaz. */
  async seatWanted(ownerId: string, roomId: string, userId: string) {
    if (!gateway || !firstIn(30, `seat:${roomId}:${userId}`)) return;
    try {
      const room = await one<{ title: string }>(pool, 'select title from rooms where id = $1', [roomId]);
      const name = await nameOf(userId);
      if (room && name) tell(ownerId, 'room', () => ({ title: room.title, body: `${name} masana oturmak istiyor`, target: { to: 'room', id: roomId, banner: true }, topic: `seat:${roomId}`, ttl: 2 * 60 * MINUTE }));
    } catch (error) {
      onError(error);
    }
  },

  seatReady(userId: string, roomId: string, title: string) {
    tell(userId, 'room', () => ({ title, body: 'İsteğin kabul edildi, yerin hazır', target: { to: 'room', id: roomId }, topic: `ready:${roomId}`, ttl: 2 * 60 * MINUTE }));
  },

  selfie(userId: string, accepted: boolean) {
    tell(userId, 'account', () => ({
      title: 'Selfie doğrulama', body: accepted ? 'Profilin onaylandı' : 'Bu kez onaylayamadık, yeniden deneyebilirsin',
      target: { to: 'selfie' }, topic: 'selfie', ttl: 72 * 60 * MINUTE,
    }));
  },

  reopened(userId: string) {
    tell(userId, 'account', () => ({ title: 'Hesabın yeniden açık', body: 'İtirazını haklı bulduk', target: { to: 'home' }, topic: 'account', ttl: 72 * 60 * MINUTE }));
  },
};

/**
 * Yeni beğenileri toplu bildirir. Kimden geldiği hiçbir pakette yazmaz. Odadan gizlice beğenen hiç sayılmaz:
 * orada kişiye "karşılıklı değilse öğrenmez" diye söz veriyoruz. Son bir dakikadakiler, geri alınabilsin diye bekler.
 */
export async function tellLikes(now = new Date()): Promise<void> {
  if (!gateway) return;
  const hour = Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Istanbul' }).format(now));
  if (hour < DAY.from || hour >= DAY.to) return;
  // Sayılan beğeniler aynı sorguda bildirilmiş sayılır; iki sunucu aynı kişiye iki kez haber vermez.
  const due = await rows<{ id: string; n: number }>(
    pool,
    `update users u set likes_told_at = now() - interval '1 minute' from (
       select t.id, count(*) as n from users t join swipes s on s.to_id = t.id join users f on f.id = s.from_id
       where t.likes_told_at <= now() - make_interval(hours => $1) and not 'like' = any(t.push_off)
         and exists (select 1 from devices d join sessions x on x.token_hash = d.session where x.user_id = t.id)
         and s.kind <> 'pass' and s.source = 'swipe' and greatest(s.created_at, f.seen_from) > t.likes_told_at and s.created_at <= now() - interval '1 minute'
         and f.onboarded and has_photo(f.id) and not is_blocked(t.id, f.id)
         and not exists (select 1 from swipes mine where mine.from_id = t.id and mine.to_id = f.id)
       group by t.id limit 1000) x
     where u.id = x.id and u.likes_told_at <= now() - make_interval(hours => $1) returning u.id, x.n`, [LIKES_EVERY_HOURS]);
  const messages: PushMessage[] = [];
  for (const { id, n } of due) {
    messages.push(...await addressed(id, 'like', () => ({
      title: 'Beğenenler', body: n > 1 ? `${n} kişi seni beğendi` : 'Biri seni beğendi', target: { to: 'likes' }, topic: 'like', ttl: 12 * 60 * MINUTE,
    })));
  }
  await deliver(messages);
}

/** Gönderilenlerin sonucunu sorar; uygulamayı silen telefonun adresi silinir. */
export async function checkReceipts(): Promise<void> {
  if (!gateway) return;
  const due = await rows<{ id: string; token: string }>(pool, 'select id, token from push_tickets where check_at <= now() order by check_at limit $1', [RECEIPT_LIMIT]);
  if (!due.length) return;
  const receipts = await gateway.receipts(due.map((t) => t.id));
  for (const { id, token } of due) {
    const receipt = receipts[id];
    if (receipt?.status === 'error') {
      if (isGone(receipt)) await forget(token);
      else onError(new Error(`bildirim ulaşmadı: ${receipt.details?.error ?? ''} ${receipt.message ?? ''}`));
    }
  }
  const known = due.filter((t) => receipts[t.id]).map((t) => t.id);
  // Expo sonuçları bir gün saklar; belli olmayan bir saat sonra yeniden sorulur.
  await pool.query(`delete from push_tickets where id = any($1) or created_at < now() - interval '1 day'`, [known]);
  await pool.query(`update push_tickets set check_at = now() + interval '1 hour' where id = any($1)`, [due.map((t) => t.id)]);
}

const loadSettings = async (userId: string): Promise<NoticeSettings> => {
  const row = (await one<{ push_off: string[]; push_text: boolean }>(pool, 'select push_off, push_text from users where id = $1', [userId]))!;
  return { on: NOTICE_KINDS.map((k) => k.id).filter((id) => !row.push_off.includes(id)), showText: row.push_text };
};

export function noticeRoutes(app: FastifyInstance) {
  app.get('/me/notices', (request) => loadSettings(request.userId));

  app.put('/me/notices', async (request) => {
    const ids = NOTICE_KINDS.map((k) => k.id);
    const { on, showText } = z.object({ on: z.array(z.enum(ids as [NoticeKind, ...NoticeKind[]])), showText: z.boolean() }).parse(request.body);
    // Beğeniler yeniden açılınca kapalıyken birikenler bildirilmez.
    await pool.query(
      `update users set push_off = $2, push_text = $3,
         likes_told_at = case when 'like' = any(push_off) and not 'like' = any($2) then greatest(likes_told_at, now() - make_interval(hours => $4)) else likes_told_at end
       where id = $1`,
      [request.userId, ids.filter((id) => !on.includes(id)), showText, LIKES_EVERY_HOURS]);
    return loadSettings(request.userId);
  });

  /** Bu oturumun telefonu. İzin geri alınınca `null` gelir. */
  app.put('/me/device', async (request) => {
    const { token } = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[.{1,200}\]$/).nullable() }).parse(request.body);
    const session = sessionOf(request);
    await transaction(async (db) => {
      // Aynı telefonda başka bir hesaba geçildiyse adres yeni oturumundur.
      await db.query('delete from devices where token = $1 and session <> $2 or session = $2 and token is distinct from $1', [token, session]);
      if (!token) return;
      const added = await one(db, 'insert into devices (session, token) values ($1, $2) on conflict do nothing returning token', [session, token]);
      // İzin yeni verildiyse aylar öncesinin beğenileri değil, son birkaç saatinkiler bildirilir.
      if (added) await db.query('update users set likes_told_at = greatest(likes_told_at, now() - make_interval(hours => $2)) where id = $1', [request.userId, LIKES_EVERY_HOURS]);
    });
    return { ok: true };
  });
}

/** Bildirimleri açar; çağrılmazsa hiçbir şey gönderilmez. Dönen işlev durdurur. */
export function startNotices(push: PushGateway, report: (error: unknown) => void, delay = 3_000): () => void {
  gateway = push;
  onError = report;
  messageDelay = delay;
  lately.clear();
  const sweep = setInterval(() => {
    tellLikes().catch(onError);
    checkReceipts().catch(onError);
  }, 60_000);
  return () => {
    gateway = null;
    clearInterval(sweep);
    for (const timer of waiting.values()) clearTimeout(timer);
    waiting.clear();
  };
}
