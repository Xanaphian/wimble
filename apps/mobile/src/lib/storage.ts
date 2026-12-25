import * as SecureStore from 'expo-secure-store';

/** Oturum anahtarı telefonda Keychain / Keystore içinde durur. */
export const tokenStore = {
  get: () => SecureStore.getItemAsync('wimble.token'),
  set: (token: string) => SecureStore.setItemAsync('wimble.token', token),
  clear: () => SecureStore.deleteItemAsync('wimble.token'),
};

export const themeStore = {
  get: () => SecureStore.getItemAsync('wimble.theme'),
  set: (theme: string) => SecureStore.setItemAsync('wimble.theme', theme),
};
