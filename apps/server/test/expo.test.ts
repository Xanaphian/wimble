import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { expoGateway, type PushMessage } from '../src/expo.ts';

type Seen = { url: string; auth: string | undefined; body: any };
let stop = () => {};
afterEach(() => stop());

/** Expo'nun yerine geçen yerel sunucu. Her istekte sıradaki yanıtı verir. */
async function fake(...answers: [number, object][]) {
  const seen: Seen[] = [];
  const read = async (request: IncomingMessage) => { let text = ''; for await (const part of request) text += part; return JSON.parse(text); };
  const server = createServer(async (request, reply) => {
    seen.push({ url: request.url!, auth: request.headers.authorization, body: await read(request) });
    const [status, body] = answers[Math.min(seen.length, answers.length) - 1]!;
    reply.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  stop = () => void server.close();
  return { seen, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}
const message: PushMessage = { to: 'ExpoPushToken[a]', title: 'Ada', body: 'Sana yazdı', data: {}, channelId: 'message', collapseId: 'x', tag: 'x', ttl: 60, priority: 'high', sound: 'default', badge: 1 };

test('iletileri ve sonuç sorusunu Expo’nun beklediği biçimde yollar', async () => {
  const { seen, base } = await fake([200, { data: [{ status: 'ok', id: 'b1' }] }], [200, { data: { b1: { status: 'ok' } } }]);
  const expo = expoGateway('anahtar', base, []);
  expect(await expo.send([message])).toEqual([{ status: 'ok', id: 'b1' }]);
  expect(await expo.receipts(['b1'])).toEqual({ b1: { status: 'ok' } });
  expect(seen).toEqual([{ url: '/send', auth: 'Bearer anahtar', body: [message] }, { url: '/getReceipts', auth: 'Bearer anahtar', body: { ids: ['b1'] } }]);
});

test('geçici hatada yeniden dener, kalıcı hatada denemez', async () => {
  const busy = await fake([429, {}], [503, {}], [200, { data: [{ status: 'ok', id: 'b1' }] }]);
  expect(await expoGateway('', busy.base, [1, 1, 1]).send([message])).toHaveLength(1);
  expect(busy.seen).toHaveLength(3);
  expect(busy.seen[0]!.auth).toBeUndefined();
  stop();
  const wrong = await fake([400, { errors: [{ code: 'PUSH_TOO_MANY_EXPERIENCE_IDS' }] }]);
  await expect(expoGateway('', wrong.base, [1, 1, 1]).send([message])).rejects.toThrow('PUSH_TOO_MANY_EXPERIENCE_IDS');
  expect(wrong.seen).toHaveLength(1);
});
