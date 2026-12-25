import type { ServerEvent } from '@wimble/shared';
import type { WebSocket } from 'ws';

// Canlı bağlantılar bu sürecin belleğinde durur. Birden fazla sunucu
// çalıştırılacağı gün olaylar Redis ya da Postgres NOTIFY üzerinden dağıtılmalı.
const sockets = new Map<string, Set<WebSocket>>();
let onOffline: (userId: string) => void = () => {};
let onOnline: (userId: string) => void = () => {};

export const hub = {
  onPresence(handlers: { online: (userId: string) => void; offline: (userId: string) => void }) {
    onOnline = handlers.online;
    onOffline = handlers.offline;
  },
  add(userId: string, socket: WebSocket) {
    const set = sockets.get(userId) ?? new Set();
    set.add(socket);
    sockets.set(userId, set);
    onOnline(userId);
    socket.on('close', () => {
      set.delete(socket);
      if (set.size === 0 && sockets.get(userId) === set) {
        sockets.delete(userId);
        onOffline(userId);
      }
    });
  },
  isOnline: (userId: string) => sockets.has(userId),
  send(userIds: string | Iterable<string>, event: ServerEvent) {
    const payload = JSON.stringify(event);
    for (const id of typeof userIds === 'string' ? [userIds] : userIds) {
      for (const socket of sockets.get(id) ?? []) socket.send(payload);
    }
  },
  /** Oturum kapanınca ya da hesap silinince. */
  disconnect(userId: string) {
    for (const socket of sockets.get(userId) ?? []) socket.close(4001, 'signed out');
  },
};
