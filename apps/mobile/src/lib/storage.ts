import * as SecureStore from 'expo-secure-store';

/** Oturum anahtarı telefonda Keychain / Keystore içinde durur. */
export const tokenStore = {
  get: () => SecureStore.getItemAsync('wimble.token'),
  set: (token: string) => SecureStore.setItemAsync('wimble.token', token),
  clear: () => SecureStore.deleteItemAsync('wimble.token'),
};

export const glassStore = {
  get: () => SecureStore.getItemAsync('wimble.glass'),
  set: (on: boolean) => SecureStore.setItemAsync('wimble.glass', on ? '1' : '0'),
};

export const themeStore = {
  get: () => SecureStore.getItemAsync('wimble.theme'),
  set: (theme: string) => SecureStore.setItemAsync('wimble.theme', theme),
};

/** "Şimdi değil" denince Mesajlar'daki bildirim sorusu bir daha çıkmaz. */
export const noticeStore = {
  get: () => SecureStore.getItemAsync('wimble.bildirim'),
  dismiss: () => SecureStore.setItemAsync('wimble.bildirim', '1'),
};
