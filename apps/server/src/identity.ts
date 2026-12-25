import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type AuthenticatorTransport, type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { FastifyInstance } from 'fastify';
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';
import { createSession } from './auth.ts';
import { config } from './config.ts';
import { one, pool, rows, transaction } from './db.ts';
import { HttpError } from './errors.ts';

export type Provider = 'apple' | 'google';
export type ProviderKeys = Record<Provider, JWTVerifyGetKey>;

const remoteKeys: ProviderKeys = {
  apple: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
  google: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
};
const issuers: Record<Provider, string[]> = {
  apple: ['https://appleid.apple.com'],
  google: ['https://accounts.google.com', 'accounts.google.com'],
};
const names: Record<Provider, string> = { apple: 'Apple', google: 'Google' };

async function userFor(provider: Provider, subject: string): Promise<string> {
  const find = () => one<{ id: string }>(
    pool,
    `update users set last_active_at = now() from identities i
     where i.provider = $1 and i.subject = $2 and users.id = i.user_id returning users.id`,
    [provider, subject],
  );
  const known = await find();
  if (known) return known.id;
  try {
    return await transaction(async (db) => {
      const user = await one<{ id: string }>(db, 'insert into users default values returning id');
      await db.query('insert into identities (provider, subject, user_id) values ($1, $2, $3)', [provider, subject, user!.id]);
      return user!.id;
    });
  } catch (error) {
    // Aynı kişi aynı anda iki kez dokunduysa ilk açılan hesap kullanılır.
    const winner = (error as { code?: string }).code === '23505' ? await find() : null;
    if (!winner) throw error;
    return winner.id;
  }
}

async function saveChallenge(challenge: string, userId: string | null) {
  await pool.query('delete from passkey_challenges where expires_at < now()');
  await pool.query("insert into passkey_challenges (challenge, user_id, expires_at) values ($1, $2, now() + interval '5 minutes')", [challenge, userId]);
}
/** Her soru bir kez kullanılır ve yalnızca sorulduğu işte geçerlidir. */
const takeChallenge = (userId: string | null) => async (challenge: string) =>
  !!(await one(
    pool,
    'delete from passkey_challenges where challenge = $1 and user_id is not distinct from $2 and expires_at > now() returning challenge',
    [challenge, userId],
  ));

const credential = z.looseObject({ id: z.string(), rawId: z.string(), type: z.literal('public-key'), response: z.looseObject({}), clientExtensionResults: z.looseObject({}) });
const { rpId, origins } = config.passkey;

export function identityRoutes(app: FastifyInstance, options: { authRateLimit?: number; keys?: ProviderKeys }) {
  const limited = { config: { rateLimit: { max: options.authRateLimit ?? 20, timeWindow: '1 minute' } } };
  const keys = options.keys ?? remoteKeys;

  for (const provider of ['apple', 'google'] as const) {
    app.post(`/auth/${provider}`, limited, async (request) => {
      const { idToken } = z.object({ idToken: z.string().max(8192) }).parse(request.body);
      const audience = config.clientIds[provider];
      if (!audience.length) throw new HttpError(503, `${names[provider]} ile giriş henüz açılmadı. Telefon numaranla devam et.`);
      let subject: string | undefined;
      try {
        const { payload } = await jwtVerify(idToken, keys[provider], {
          audience, issuer: issuers[provider], algorithms: ['RS256'], maxTokenAge: '10m', clockTolerance: 30, requiredClaims: ['sub', 'exp'],
        });
        subject = payload.sub;
      } catch (error) {
        // Anahtar sunucusuna ulaşılamaması kişinin hatası değil; genel hata olarak kayda geçsin.
        if (!(error instanceof errors.JOSEError) || error instanceof errors.JWKSTimeout) throw error;
      }
      if (!subject) throw new HttpError(401, `${names[provider]} girişi doğrulanamadı. Yeniden dene.`);
      return { token: await createSession(await userFor(provider, subject)) };
    });
  }

  app.post('/auth/passkey/options', limited, async () => {
    const question = await generateAuthenticationOptions({ rpID: rpId, userVerification: 'required' });
    await saveChallenge(question.challenge, null);
    return question;
  });

  app.post('/auth/passkey', limited, async (request) => {
    const response = credential.parse(request.body) as unknown as AuthenticationResponseJSON;
    const saved = await one<{ user_id: string; public_key: Buffer; counter: number; transports: AuthenticatorTransport[] }>(
      pool, 'select user_id, public_key, counter, transports from passkeys where id = $1', [response.id],
    );
    if (!saved) throw new HttpError(401, 'Bu hızlı giriş artık geçerli değil. Başka bir yolla gir.');
    const result = await verifyAuthenticationResponse({
      response, expectedChallenge: takeChallenge(null), expectedOrigin: origins, expectedRPID: rpId, requireUserVerification: true,
      credential: { id: response.id, publicKey: new Uint8Array(saved.public_key), counter: saved.counter, transports: saved.transports },
    }).catch(() => null);
    if (!result?.verified) throw new HttpError(401, 'Hızlı giriş doğrulanamadı. Yeniden dene.');
    await pool.query('update passkeys set counter = $2 where id = $1', [response.id, result.authenticationInfo.newCounter]);
    await pool.query('update users set last_active_at = now() where id = $1', [saved.user_id]);
    return { token: await createSession(saved.user_id) };
  });
}

/** Oturumu açık olan kişi, sonraki girişleri için bu cihaza anahtar kurar. */
export function passkeySetupRoutes(app: FastifyInstance) {
  app.post('/me/passkeys/options', async (request) => {
    const user = await one<{ name: string }>(pool, 'select name from users where id = $1', [request.userId]);
    const mine = await rows<{ id: string; transports: AuthenticatorTransport[] }>(pool, 'select id, transports from passkeys where user_id = $1', [request.userId]);
    const question = await generateRegistrationOptions({
      rpName: 'Wimble', rpID: rpId, userName: user!.name || 'Wimble', userID: new Uint8Array(Buffer.from(request.userId)),
      excludeCredentials: mine, authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    await saveChallenge(question.challenge, request.userId);
    return question;
  });

  app.post('/me/passkeys', async (request) => {
    const response = credential.parse(request.body) as unknown as RegistrationResponseJSON;
    const result = await verifyRegistrationResponse({
      response, expectedChallenge: takeChallenge(request.userId), expectedOrigin: origins, expectedRPID: rpId, requireUserVerification: true,
    }).catch(() => null);
    if (!result?.verified) throw new HttpError(400, 'Hızlı giriş kurulamadı. Yeniden dene.');
    const { id, publicKey, counter, transports } = result.registrationInfo.credential;
    await pool.query(
      'insert into passkeys (id, user_id, public_key, counter, transports) values ($1, $2, $3, $4, $5)',
      [id, request.userId, Buffer.from(publicKey), counter, transports ?? []],
    );
    return { ok: true };
  });
}
