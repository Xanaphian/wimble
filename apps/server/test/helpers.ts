import type { ServerEvent } from '@wimble/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../src/app.ts';
import type { SendCode } from '../src/auth.ts';
import { migrate, pool } from '../src/db.ts';
import type { ProviderKeys } from '../src/identity.ts';

let app: Awaited<ReturnType<typeof buildApp>>;
let port = 0;
let phoneCounter = 0;
const open: WebSocket[] = [];

export function useApp(options: { keys?: ProviderKeys; testPurchases?: boolean; sendCode?: SendCode } = {}) {
  beforeAll(async () => {
    await migrate();
    app = await buildApp({ sendCode: async () => {}, revealCode: true, rateLimit: 100_000, authRateLimit: 100_000, background: 'wait', ...options });
    await app.listen({ port: 0 });
    port = (app.server.address() as { port: number }).port;
  });
  beforeEach(async () => {
    for (const socket of open.splice(0)) socket.terminate();
    await pool.query('truncate users, login_codes, reports, photo_claims cascade');
  });
  afterAll(async () => {
    for (const socket of open.splice(0)) socket.terminate();
    await app.close();
    await pool.end();
  });
}

/** Yönetim sayfasının istekleri. */
export async function admin(url: string, body?: object, key = 'yonetim') {
  const res = await app.inject({ method: body ? 'POST' : 'GET', url: `/yonetim/${url}`, ...(body ? { payload: body } : {}), headers: { 'x-yonetim': key } });
  return { status: res.statusCode, body: res.json() };
}
export async function web(method: 'GET' | 'POST', url: string) {
  const res = await app.inject({ method, url, ...(method === 'POST' ? { payload: '', headers: { 'content-type': 'application/x-www-form-urlencoded' } } : {}) });
  return { status: res.statusCode, text: res.body };
}
/** Dosyayı olduğu gibi, istenen başlıklarla ister. */
export async function file(url: string, headers: Record<string, string> = {}) {
  const res = await app.inject({ method: 'GET', url, headers });
  return { status: res.statusCode, headers: res.headers, data: res.rawPayload };
}
export async function upload(path: string, image: Buffer, fields: Record<string, string>, token?: string) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append('file', new Blob([new Uint8Array(image)], { type: 'image/png' }), 'a.png');
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', body: form, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.status, body: (await res.json()) as any };
}

export async function call(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, token?: string, body?: object) {
  const res = await app.inject({
    method, url, ...(body ? { payload: body } : {}), headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return { status: res.statusCode, body: res.json() };
}

export async function login(phone: string): Promise<string> {
  const { body } = await call('POST', '/auth/code', undefined, { phone });
  return (await call('POST', '/auth/verify', undefined, { phone, code: body.devCode })).body.token;
}

export const nextPhone = () => `532${String(++phoneCounter).padStart(7, '0')}`;

export async function uploadPhoto(token: string, image?: Buffer) {
  const data = image ?? (await sharp({ create: { width: 60, height: 80, channels: 3, background: '#b3123f' } }).png().toBuffer());
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(data)], { type: 'image/png' }), 'a.png');
  const res = await fetch(`http://127.0.0.1:${port}/me/photos`, { method: 'POST', body: form, headers: { authorization: `Bearer ${token}` } });
  return { status: res.status, body: (await res.json()) as any };
}

export const profile = (over: object = {}) => ({
  name: 'Deniz', birthdate: '1998-04-02', gender: 'woman', intent: 'open', bio: '', prompts: [], interests: ['Kahve'], district: 'kadikoy',
  filters: { minAge: 18, maxAge: 99, maxKm: 30, interestedIn: ['woman', 'man', 'nonbinary'] },
  ...over,
});

/** Kişinin bekleyen bütün fotoğrafları onaylanmış sayılır. */
export const approve = (userId: string) => pool.query('update photos set shown = true, reviewed_at = now() where user_id = $1 and reviewed_at is null', [userId]);

export async function person(name: string, over: object = {}) {
  const token = await login(nextPhone());
  const uploaded = await uploadPhoto(token);
  await approve(uploaded.body.id);
  const { status, body } = await call('PUT', '/me', token, profile({ name, ...over }));
  if (status !== 200) throw new Error(JSON.stringify(body));
  return { token, id: body.id as string, name };
}

export const socketUrl = () => `ws://127.0.0.1:${port}/live`;

export async function live(token: string) {
  const events: ServerEvent[] = [];
  const socket = new WebSocket(socketUrl());
  open.push(socket);
  socket.on('message', (raw) => events.push(JSON.parse(raw.toString())));
  await new Promise((resolve) => socket.on('open', resolve));
  socket.send(token);
  const waitFor = async <T extends ServerEvent['type']>(type: T): Promise<Extract<ServerEvent, { type: T }>> => {
    for (let i = 0; i < 100; i++) {
      const found = events.find((e) => e.type === type);
      if (found) return found as Extract<ServerEvent, { type: T }>;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`${type} olayı gelmedi, gelenler: ${events.map((e) => e.type)}`);
  };
  await waitFor('ready');
  return { events, waitFor };
}

export async function raw(url: string, payload: string, headers: Record<string, string>) {
  return (await app.inject({ method: 'POST', url, payload, headers })).statusCode;
}
