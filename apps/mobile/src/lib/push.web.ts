import type { NoticeTarget } from '@wimble/shared';
import { isDemo } from './api';
import type { PushState } from './push';

// Tarayıcıda bildirim yok. Önizlemede izin penceresi de yok; "aç" denince açılmış sayılır.
let state: PushState = isDemo ? 'ask' : 'unsupported';

export const push = {
  state: async () => state,
  ask: async () => (state = 'on'),
  openSettings: async () => {},
  address: async () => 'ExponentPushToken[onizleme]',
  onOpen: (_open: (target: NoticeTarget) => void) => () => {},
  tidy: async (_keep: (target: NoticeTarget) => boolean, _unread: number) => {},
  forget: async () => {},
  seatedAt: (_roomId: string | null) => {},
};
