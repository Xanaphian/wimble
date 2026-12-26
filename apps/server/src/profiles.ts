import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import {
  ageFrom, ANYWHERE, DISTRICTS, GENDERS, INTENTS, INTERESTS, LIMITS, PLUS_PACKS, PROMPTS,
  type Candidate, type Gender, type Intent, type Me, type MyPhoto, type Photo, type PlusPackId, type PromptAnswer, type PublicProfile, type DistrictId, type ReportReason,
} from '@wimble/shared';
import { z } from 'zod';
import { config } from './config.ts';
import { dropIntro, toIntro, type IntroRow } from './intro.ts';
import { one, pool, rows, transaction, type Db } from './db.ts';
import { HttpError } from './errors.ts';
import { hub } from './hub.ts';
import { toJpeg } from './image.ts';
import { deckOf, widenFor } from './ranking.ts';
import { dropSelfie } from './verify.ts';
import { closeOwnRoom, leaveCurrentRoom, withdrawRequests } from './rooms.ts';
import { fingerprint, photoFile, photoHue } from './tone.ts';

const ids = <T extends string>(list: readonly { id: T }[]) => z.enum(list.map((x) => x.id) as [T, ...T[]]);

const unique = <T>(list: T[]) => [...new Set(list)];

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Adın en az 2 harf olmalı.').max(30),
  birthdate: z.iso.date('Doğum tarihini kontrol et.'),
  gender: ids<Gender>(GENDERS),
  intent: ids<Intent>(INTENTS),
  bio: z.string().trim().max(LIMITS.bio),
  prompts: z.array(z.object({ id: ids(PROMPTS), answer: z.string().trim().min(1).max(LIMITS.promptAnswer) })).max(LIMITS.maxPrompts)
    .refine((list) => new Set(list.map((p) => p.id)).size === list.length, 'Aynı soruyu iki kez yanıtlayamazsın.'),
  interests: z.array(z.enum(INTERESTS)).max(LIMITS.maxInterests).transform(unique),
  district: ids<DistrictId>(DISTRICTS),
  filters: z.object({
    minAge: z.number().int().min(LIMITS.minAge).max(LIMITS.maxAge),
    maxAge: z.number().int().min(LIMITS.minAge).max(LIMITS.maxAge),
    maxKm: z.number().int().min(1).max(ANYWHERE),
    interestedIn: z.array(ids<Gender>(GENDERS)).min(1, 'En az bir seçenek işaretle.').transform(unique),
  }).refine((f) => f.minAge <= f.maxAge, 'Yaş aralığını kontrol et.'),
});

type UserRow = {
  id: string; phone: string | null; name: string; birthdate: string | null; gender: Gender; intent: Intent; bio: string;
  prompts: PromptAnswer[]; interests: string[]; district: DistrictId; onboarded: boolean;
  min_age: number; max_age: number; max_km: number; interested_in: Gender[];
  photos: { id: string; file: string }[];
  verified_at: Date | null; plus_until: Date | null; closed_at: Date | null; closed_reason: ReportReason | null;
} & IntroRow;
type CandidateRow = UserRow & { km: number; super_liked_you: boolean };

const PHOTOS = `(select coalesce(json_agg(json_build_object('id', p.id, 'file', p.file) order by p.position), '[]')
                 from photos p where p.user_id = u.id and p.shown) as photos`;
/** Sahibi, bekleyen ve kaldırılan fotoğraflarını da durumlarıyla görür. */
const OWN_PHOTOS = `(select coalesce(json_agg(json_build_object('id', p.id, 'file', p.file, 'rule', p.rejected_for,
                       'status', case when p.rejected_for is not null then 'rejected' when p.shown then 'ok' else 'waiting' end)
                       order by p.rejected_for is not null, p.position), '[]')
                     from photos p where p.user_id = u.id) as photos`;

export const photoUrl = (file: string) => `/photos/${file}`;
const toPhotos = (row: UserRow): Photo[] => row.photos.map((p) => ({ id: p.id, url: photoUrl(p.file) }));

function toPublic(row: UserRow): PublicProfile {
  return {
    id: row.id, name: row.name, age: ageFrom(row.birthdate!), gender: row.gender, intent: row.intent, bio: row.bio,
    prompts: row.prompts, interests: row.interests, district: row.district, photos: toPhotos(row),
    verified: !!row.verified_at, voiceIntro: toIntro(row),
  };
}
const toCandidate = (row: CandidateRow): Candidate => ({
  ...toPublic(row), distanceKm: Math.round(row.km), superLikedYou: row.super_liked_you,
});

export async function superLikesLeft(db: Db, userId: string): Promise<number> {
  const used = await one<{ n: number }>(
    db, `select count(*) as n from swipes where from_id = $1 and kind = 'super' and created_at > now() - interval '1 day'`, [userId]);
  return Math.max(0, LIMITS.superLikesPerDay - used!.n);
}

export async function loadMe(userId: string): Promise<Me> {
  type Row = Omit<UserRow, 'photos'> & {
    photos: (Pick<MyPhoto, 'id' | 'status' | 'rule'> & { file: string })[];
    shown: number; selfie: Me['selfie']; appeal: 'none' | 'waiting' | 'rejected';
  };
  // Kaydıran herkes profili görmüştür; ayrıca kimin baktığını tutmaya gerek kalmaz.
  const row = (await one<Row>(
    pool,
    `select u.*, ${OWN_PHOTOS},
       (select count(*) from swipes s where s.to_id = u.id and s.source = 'swipe' and s.created_at > now() - interval '7 days') as shown,
       coalesce((select case when rejected_at is null then 'waiting' else 'rejected' end from selfies s where s.user_id = u.id), 'none') as selfie,
       coalesce((select case when decided_at is null then 'waiting' else 'rejected' end from appeals a
                 where a.user_id = u.id and a.created_at > u.closed_at order by a.created_at desc limit 1), 'none') as appeal
     from users u where id = $1`, [userId]))!;
  return {
    id: row.id, phone: row.phone, name: row.name, birthdate: row.birthdate, gender: row.gender, intent: row.intent,
    bio: row.bio, prompts: row.prompts, interests: row.interests, district: row.district,
    photos: row.photos.map((p) => ({ id: p.id, url: photoUrl(p.file), status: p.status, rule: p.rule })),
    onboarded: row.onboarded,
    filters: { minAge: row.min_age, maxAge: row.max_age, maxKm: row.max_km, interestedIn: row.interested_in },
    superLikesLeft: await superLikesLeft(pool, userId),
    verified: !!row.verified_at, shownThisWeek: row.shown, selfie: row.selfie,
    plusUntil: row.plus_until && row.plus_until > new Date() ? row.plus_until.toISOString() : null,
    voiceIntro: toIntro(row),
    closed: row.closed_at && { rule: row.closed_reason ?? 'other', at: row.closed_at.toISOString(), appeal: row.appeal },
  };
}

const candidateColumns = `u.*, ${PHOTOS}, km_between(me.lat, me.lng, u.lat, u.lng) as km,
  exists (select 1 from swipes s where s.from_id = u.id and s.to_id = me.id and s.kind = 'super') and sees_liker(me.id, u.id) as super_liked_you`;

/** Kimliğe göre. Kaydını bitirmemiş, engelli ya da kapalı hesaplar listede olmaz. */
export async function loadCandidates(viewerId: string, userIds: string[]): Promise<Map<string, Candidate>> {
  if (!userIds.length) return new Map();
  const list = await rows<CandidateRow>(
    pool, `select ${candidateColumns} from users u, users me
           where me.id = $1 and u.id = any($2) and u.onboarded and not is_blocked(me.id, u.id)`, [viewerId, userIds]);
  return new Map(list.map((row) => [row.id, toCandidate(row)]));
}
export const loadCandidate = async (viewerId: string, userId: string): Promise<Candidate | null> => (await loadCandidates(viewerId, [userId])).get(userId) ?? null;

export function profileRoutes(app: FastifyInstance, options: { testPurchases?: boolean }) {
  /** Tek seferlik paket. Süre biter, hiçbir şey kendiliğinden yenilenmez. */
  app.post('/me/plus', async (request) => {
    const { pack } = z.object({ pack: z.enum(PLUS_PACKS.map((p) => p.id) as [PlusPackId, ...PlusPackId[]]) }).parse(request.body);
    // Ödeme sağlayıcısı bağlanınca satın alma burada doğrulanacak. O güne kadar yalnızca geliştirmede açılır.
    if (!options.testPurchases) throw new HttpError(503, 'Ödeme henüz açılmadı.');
    await pool.query('update users set plus_until = greatest(plus_until, now()) + make_interval(days => $2) where id = $1',
      [request.userId, PLUS_PACKS.find((p) => p.id === pack)!.days]);
    return loadMe(request.userId);
  });

  app.get('/me', (request) => loadMe(request.userId));

  app.put('/me', async (request) => {
    const input = profileSchema.parse(request.body);
    if (ageFrom(input.birthdate) < LIMITS.minAge) throw new HttpError(403, 'Wimble 18 yaş ve üzeri için.');
    if (ageFrom(input.birthdate) > LIMITS.maxAge) throw new HttpError(400, 'Doğum tarihini kontrol et.');
    const me = await loadMe(request.userId);
    if (!me.onboarded && !me.photos.some((p) => p.status !== 'rejected')) throw new HttpError(400, 'En az bir fotoğraf ekle.');
    if (me.onboarded && me.birthdate !== input.birthdate) throw new HttpError(400, 'Doğum tarihi sonradan değiştirilemez.');
    if (me.gender !== input.gender) await dropSelfie(request.userId);
    const place = DISTRICTS.find((d) => d.id === input.district)!;
    await pool.query(
      // Selfie'ye bakan kişi cinsiyeti de görür; değişirse onay yeniden istenir.
      `update users set onboarded = true, name = $2, birthdate = $3, verified_at = case when gender = $4 then verified_at end, gender = $4, intent = $5, bio = $6, prompts = $7,
         interests = $8, district = $9, lat = $10, lng = $11, min_age = $12, max_age = $13, max_km = $14, interested_in = $15
       where id = $1`,
      [request.userId, input.name, input.birthdate, input.gender, input.intent, input.bio, JSON.stringify(input.prompts),
        input.interests, input.district, place.lat, place.lng,
        input.filters.minAge, input.filters.maxAge, input.filters.maxKm, input.filters.interestedIn],
    );
    return loadMe(request.userId);
  });

  app.delete('/me', async (request) => {
    await closeOwnRoom(request.userId);
    await leaveCurrentRoom(request.userId);
    const files = await rows<{ file: string }>(pool, 'select file from photos where user_id = $1', [request.userId]);
    const partners = await rows<{ id: string; other: string }>(
      pool, 'select id, case when a = $1 then b else a end as other from matches where (a = $1 or b = $1) and ended_at is null', [request.userId]);
    await withdrawRequests(request.userId);
    await dropSelfie(request.userId);
    await dropIntro(request.userId);
    await pool.query('delete from room_messages where sender_id = $1', [request.userId]);
    // Numaranın giriş kaydı da gider. Numarasını kapatanınki durur, yoksa ona yeniden kod gönderilirdi.
    await pool.query('delete from login_codes where stopped_at is null and phone = (select phone from users where id = $1)', [request.userId]);
    await pool.query('delete from users where id = $1', [request.userId]);
    for (const m of partners) hub.send(m.other, { type: 'unmatch', matchId: m.id });
    hub.disconnect(request.userId);
    await Promise.all(files.map((f) => unlink(join(config.uploadDir, f.file)).catch(() => {})));
    return { ok: true };
  });

  app.post('/me/photos', async (request) => {
    const upload = await request.file();
    if (!upload) throw new HttpError(400, 'Fotoğraf seçilmedi.');
    const data = await upload.toBuffer();
    await mkdir(config.uploadDir, { recursive: true });
    const image = await toJpeg(data, 'cover');
    const file = photoFile(randomUUID(), await photoHue(image));
    const print = await fingerprint(image);
    await writeFile(join(config.uploadDir, file), image);
    const saved = await transaction(async (db) => {
      await db.query('select 1 from users where id = $1 for update', [request.userId]);
      const added = await one(db, `insert into photos (user_id, file, fingerprint, shown, position)
        select $1, $2, $4::bit(64), $5, coalesce(max(position) + 1, 0) from photos where user_id = $1 having count(*) < $3 returning id`,
      [request.userId, file, LIMITS.maxPhotos, print, config.photoReview === 'after']);
      // Onay, bakılan fotoğraflar içindi; yeni fotoğraf gelince yeniden istenir.
      if (added) await db.query('update users set verified_at = null where id = $1', [request.userId]);
      return added;
    }).catch(async (error) => {
      // Bu sırada hesap silindiyse dosya sahipsiz kalmasın.
      await unlink(join(config.uploadDir, file)).catch(() => {});
      throw error;
    });
    if (!saved) {
      await unlink(join(config.uploadDir, file));
      throw new HttpError(400, `En fazla ${LIMITS.maxPhotos} fotoğraf ekleyebilirsin.`);
    }
    return loadMe(request.userId);
  });

  app.delete<{ Params: { id: string } }>('/me/photos/:id', async (request) => {
    const removed = await transaction(async (db) => {
      const user = await one<{ onboarded: boolean }>(db, 'select onboarded from users where id = $1 for update', [request.userId]);
      // Kaldırılmış fotoğraf her zaman silinebilir, geride kalanlardan da sayılmaz.
      const last = await one(
        db, `select 1 from photos p where p.id = $1 and p.user_id = $2 and p.rejected_for is null
               and not exists (select 1 from photos o where o.user_id = $2 and o.id <> $1 and o.rejected_for is null)`, [request.params.id, request.userId]);
      if (user!.onboarded && last) throw new HttpError(400, 'Profilinde en az bir fotoğraf kalmalı.');
      return one<{ file: string }>(db, 'delete from photos where id = $1 and user_id = $2 returning file', [request.params.id, request.userId]);
    });
    if (removed) await unlink(join(config.uploadDir, removed.file)).catch(() => {});
    return loadMe(request.userId);
  });

  /** Fotoğrafı ilk sıraya alır. */
  app.post<{ Params: { id: string } }>('/me/photos/:id/first', async (request) => {
    await pool.query(
      `update photos set position = (select min(position) - 1 from photos where user_id = $2) where id = $1 and user_id = $2`,
      [request.params.id, request.userId]);
    return loadMe(request.userId);
  });

  app.get('/discover', async (request): Promise<Candidate[]> => {
    await pool.query('update users set last_active_at = now() where id = $1', [request.userId]);
    const deck = await deckOf(request.userId);
    const list = await rows<CandidateRow>(
      pool, `select ${candidateColumns} from users u, users me where me.id = $1 and u.id = any($2)`, [request.userId, deck.map((d) => d.id)]);
    const byId = new Map(list.map((r) => [r.id, r]));
    return deck.flatMap(({ id, why }) => (byId.has(id) ? [{ ...toCandidate(byId.get(id)!), why }] : []));
  });

  /** Liste bitince: hangi filtre biraz açılırsa kaç kişi çıkar. */
  app.get('/discover/widen', async (request) => ({ widen: await widenFor(request.userId) }));

  app.get<{ Params: { id: string } }>('/people/:id', async (request) => {
    const person = await loadCandidate(request.userId, request.params.id);
    // Profil yalnızca eşleşilen, açılmış bir beğeninin sahibi ya da aynı masadaki kişiye açılır. Oturmak isteyeni yalnızca oda sahibi görür.
    const allowed = person && (await one(
      pool,
      `select 1 where exists (select 1 from matches where ((a = $1 and b = $2) or (a = $2 and b = $1)) and ended_at is null)
         or exists (select 1 from swipes where from_id = $2 and to_id = $1 and kind <> 'pass' and source = 'swipe' and sees_liker($1, $2))
         or exists (select 1 from room_members x join room_members y using (room_id)
                    join rooms r on r.id = x.room_id
                    where x.user_id = $1 and y.user_id = $2 and x.status = 'in' and (y.status = 'in' or (y.status = 'pending' and r.owner_id = $1)))`,
      [request.userId, request.params.id]));
    if (!allowed) throw new HttpError(404, 'Bu profile artık ulaşılamıyor.');
    return person;
  });
}
