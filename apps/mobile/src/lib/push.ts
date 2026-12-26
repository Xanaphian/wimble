import { NOTICE_KINDS, type NoticeTarget } from '@wimble/shared';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

/** ask: henüz sorulmadı. denied: telefonun ayarlarından açılmalı. unsupported: burada bildirim yok. */
export type PushState = 'unknown' | 'unsupported' | 'ask' | 'denied' | 'on';

// Expo hesabı bağlanınca (`eas init`) app.json'a yazılır; o zamana kadar adres alınamaz.
const ready = !!(Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId);
let seated: string | null = null;

const targetOf = (notification: Notifications.Notification): NoticeTarget | null => {
  const { to, id } = (notification.request.content.data ?? {}) as { to?: unknown; id?: unknown };
  if (to === 'likes' || to === 'selfie' || to === 'home') return { to };
  return (to === 'chat' || to === 'room') && typeof id === 'string' && /^[\w-]+$/.test(id) ? { to, id } : null;
};

// Uygulama açıkken olanlar zaten ekranda görünür. Tek istisna: odana oturmak isteyen biri var ve sen masada değilsin.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const target = targetOf(notification);
    const show = target?.to === 'room' && notification.request.content.data?.banner === true && target.id !== seated;
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
  },
});

/** Android'de bildirim ancak kanalı varsa görünür, izin de ancak kanal varsa sorulur. */
async function channels() {
  if (Platform.OS !== 'android') return;
  const { HIGH, LOW } = Notifications.AndroidImportance;
  for (const { id, label } of [...NOTICE_KINDS, { id: 'account', label: 'Hesabın' } as const]) {
    await Notifications.setNotificationChannelAsync(id, { name: label, importance: id === 'like' || id === 'account' ? LOW : HIGH });
  }
}

const read = (p: Notifications.NotificationPermissionsStatus): PushState =>
  p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL ? 'on' : p.canAskAgain ? 'ask' : 'denied';

export const push = {
  state: async (): Promise<PushState> => (ready ? read(await Notifications.getPermissionsAsync()) : 'unsupported'),
  ask: async (): Promise<PushState> => {
    await channels();
    return read(await Notifications.requestPermissionsAsync()) === 'on' ? 'on' : 'denied';
  },
  openSettings: () => Linking.openSettings(),
  /** Bu telefonun bildirim adresi. */
  address: async (): Promise<string> => {
    await channels();
    return (await Notifications.getExpoPushTokenAsync()).data;
  },
  /** Bildirime dokunulunca çalışır; uygulamayı açan dokunuş da sayılır. */
  onOpen: (open: (target: NoticeTarget) => void): (() => void) => {
    let last: string | null = null;
    const handle = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      // Aynı sohbetin yeni bildirimi eskisinin kimliğini taşır; onu zamanı ayırır.
      const key = `${response.notification.request.identifier} ${response.notification.date}`;
      if (key === last) return;
      last = key;
      const target = targetOf(response.notification);
      if (target) open(target);
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
    };
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    void Notifications.getLastNotificationResponseAsync().then(handle, () => {});
    return () => sub.remove();
  },
  /** Eskiyen bildirimleri kaldırır, simgedeki sayıyı günceller. */
  tidy: async (keep: (target: NoticeTarget) => boolean, unread: number) => {
    if (Platform.OS === 'ios') await Notifications.setBadgeCountAsync(unread);
    for (const shown of await Notifications.getPresentedNotificationsAsync()) {
      const target = targetOf(shown);
      if (target && !keep(target)) await Notifications.dismissNotificationAsync(shown.request.identifier);
    }
  },
  /** Çıkış yapılınca: internet yokken bile bu telefona o hesabın bildirimi gelmesin. */
  forget: async () => {
    await Notifications.dismissAllNotificationsAsync();
    if (Platform.OS === 'ios') await Notifications.setBadgeCountAsync(0);
    if (ready) await Notifications.unregisterForNotificationsAsync();
  },
  seatedAt: (roomId: string | null) => { seated = roomId; },
};
