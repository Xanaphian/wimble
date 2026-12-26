import type { ServerEvent } from '@wimble/shared';
import type { WebSocket } from 'ws';

// Canlı bağlantılar bu sürecin belleğinde durur. Birden fazla sunucu
// çalıştırılacağı gün olaylar Redis ya da Postgres NOTIFY üzerinden dağıtılmalı.
/** Kişinin bağlantıları ve her birinin hangi oturumla açıldığı. */
const sockets = new Map<string, Map<WebSocket, string>>();
let onOffline: (userId: string) => void = () => {};
let onOnline: (userId: string) => void = () => {};

export const hub = {
  onPresence(handlers: { online: (userId: string) => void; offline: (userId: string) => void }) {
    onOnline = handlers.online;
    onOffline = handlers.offline;
  },
  add(userId: string, socket: WebSocket, session: string) {
    const mine = sockets.get(userId) ?? new Map();
    mine.set(socket, session);
    sockets.set(userId, mine);
    onOnline(userId);
    socket.on('close', () => {
      mine.delete(socket);
      if (mine.size === 0 && sockets.get(userId) === mine) {
        sockets.delete(userId);
        onOffline(userId);
      }
    });
  },
  isOnline: (userId: string) => sockets.has(userId),
  send(userIds: string | Iterable<string>, event: ServerEvent) {
    const payload = JSON.stringify(event);
    for (const id of typeof userIds === 'string' ? [userIds] : userIds) {
      for (const socket of sockets.get(id)?.keys() ?? []) socket.send(payload);
    }
  },
  /** Hesap silinince bütün bağlantılar, çıkış yapılınca yalnızca o oturumunkiler kapanır. */
  disconnect(userId: string, session?: string) {
    for (const [socket, opened] of sockets.get(userId) ?? []) if (!session || opened === session) socket.close(4001, 'signed out');
  },
};
