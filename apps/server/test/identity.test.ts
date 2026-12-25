import { generateKeyPair, SignJWT } from 'jose';
import { describe, expect, test } from 'vitest';
import { config } from '../src/config.ts';
import { call, login, nextPhone, useApp } from './helpers.ts';

const { privateKey, publicKey } = await generateKeyPair('RS256');
const stranger = await generateKeyPair('RS256');
config.clientIds.apple = ['app.wimble'];
config.clientIds.google = ['web-id', 'ios-id'];
useApp({ keys: { apple: async () => publicKey, google: async () => publicKey } });

const sign = (over: { iss?: string; aud?: string; sub?: string; age?: number; key?: typeof privateKey } = {}) => {
  const now = Math.floor(Date.now() / 1000) - (over.age ?? 0);
  return new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setIssuer(over.iss ?? 'https://accounts.google.com')
    .setAudience(over.aud ?? 'ios-id').setSubject(over.sub ?? 'kisi-1').setIssuedAt(now).setExpirationTime(now + 3600).sign(over.key ?? privateKey);
};
const google = async (idToken: string) => call('POST', '/auth/google', undefined, { idToken });

describe('Apple ve Google ile giriş', () => {
  test('aynı kişi hep aynı hesaba girer, aynı anda iki kez dokunsa bile', async () => {
    const idToken = await sign();
    const both = await Promise.all([google(idToken), google(idToken)]);
    const again = await google(await sign());
    const ids = await Promise.all([...both, again].map(async (r) => (await call('GET', '/me', r.body.token)).body.id));
    expect(ids[0]).toBeTruthy();
    expect(new Set(ids).size).toBe(1);
    expect((await call('GET', '/me', again.body.token)).body.phone).toBeNull();
  });

  test('Apple ve Google kimlikleri birbirine karışmaz', async () => {
    const a = await call('POST', '/auth/apple', undefined, { idToken: await sign({ iss: 'https://appleid.apple.com', aud: 'app.wimble' }) });
    const g = await google(await sign());
    const [me, other] = await Promise.all([a, g].map(async (r) => (await call('GET', '/me', r.body.token)).body.id));
    expect(me).toBeTruthy();
    expect(me).not.toBe(other);
  });

  test('başka uygulamaya verilen, eski, sahte ya da yanlış yerden gelen kimlik reddedilir', async () => {
    const bad = [{ aud: 'baska-uygulama' }, { iss: 'https://appleid.apple.com' }, { age: 900 }, { key: stranger.privateKey }];
    for (const over of bad) expect((await google(await sign(over))).status).toBe(401);
    expect((await google('bozuk')).status).toBe(401);
  });

  test('ayarlanmamış sağlayıcı ne yapılacağını söyler', async () => {
    const saved = config.clientIds.google;
    config.clientIds.google = [];
    const { status, body } = await google(await sign());
    config.clientIds.google = saved;
    expect(status).toBe(503);
    expect(body.error).toMatch(/Telefon/);
  });
});

test('sahte hızlı giriş anahtarı kabul edilmez', async () => {
  const fake = { id: 'x', rawId: 'x', type: 'public-key', response: {}, clientExtensionResults: {} };
  expect((await call('POST', '/auth/passkey', undefined, fake)).status).toBe(401);
  const token = await login(nextPhone());
  expect((await call('POST', '/me/passkeys', token, fake)).status).toBe(400);
  expect((await call('POST', '/me/passkeys/options')).status).toBe(401);
});
