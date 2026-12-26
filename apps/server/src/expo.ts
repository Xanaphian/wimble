import { setTimeout as sleep } from 'node:timers/promises';

export type PushMessage = {
  to: string; title: string; body: string; data: object;
  /** Android kanalı. Telefonda yoksa bildirim hiç görünmez; uygulama hepsini açılışta kurar. */
  channelId: string;
  /** Aynı konudaki yeni bildirim eskisinin yerine geçer: iPhone'da collapseId, Android'de tag. */
  collapseId: string; tag: string;
  ttl: number; priority: 'high' | 'normal'; sound: 'default' | null; badge: number;
};
type Failure = { status: 'error'; message?: string; details?: { error?: string } };
export type Ticket = { status: 'ok'; id: string } | Failure;
export type Receipt = { status: 'ok' } | Failure;

/** Bildirimi telefona ulaştıran servis. */
export type PushGateway = {
  /** Yanıtlar iletilerle aynı sırada gelir. */
  send: (messages: PushMessage[]) => Promise<Ticket[]>;
  /** Henüz belli olmayan sonuçlar yanıtta yer almaz. */
  receipts: (ids: string[]) => Promise<Record<string, Receipt>>;
};

/** Bir istekte gidebilecek en fazla ileti ve sorulabilecek en fazla sonuç. */
export const SEND_LIMIT = 100;
export const RECEIPT_LIMIT = 1000;

/** Expo'nun bildirim servisi; iPhone'a Apple, Android'e Google üzerinden gider. */
export function expoGateway(accessToken: string, base = 'https://exp.host/--/api/v2/push', waits = [1_000, 5_000, 25_000]): PushGateway {
  const post = async (path: string, body: object): Promise<any> => {
    for (let turn = 0; ; turn++) {
      let failure: Error;
      try {
        const response = await fetch(`${base}/${path}`, {
          method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
          headers: { 'content-type': 'application/json', accept: 'application/json', ...(accessToken && { authorization: `Bearer ${accessToken}` }) },
        });
        if (response.ok) return (await response.json() as { data: unknown }).data;
        failure = new Error(`Expo ${response.status}: ${(await response.text()).slice(0, 300)}`);
        // Yoğunluk ve sunucu hatası geçicidir; öteki hatalar yinelemekle düzelmez.
        if (response.status !== 429 && response.status < 500) turn = waits.length;
      } catch (error) {
        failure = error as Error;
      }
      if (turn >= waits.length) throw failure;
      await sleep(waits[turn]!, undefined, { ref: false });
    }
  };
  return {
    send: (messages) => post('send', messages),
    receipts: (ids) => post('getReceipts', { ids }),
  };
}
