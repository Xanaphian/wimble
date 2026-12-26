// Gizli sekmede ya da gömülü sayfada depolama kapalı olabilir; oturum o zaman yalnızca sayfa açıkken sürer.
const attempt = <T,>(work: () => T): T | null => {
  try {
    return work();
  } catch {
    return null;
  }
};
export const tokenStore = {
  get: async () => attempt(() => localStorage.getItem('wimble.token')),
  set: async (token: string) => void attempt(() => localStorage.setItem('wimble.token', token)),
  clear: async () => void attempt(() => localStorage.removeItem('wimble.token')),
};
export const glassStore = {
  get: async () => attempt(() => localStorage.getItem('wimble.glass')),
  set: async (on: boolean) => void attempt(() => localStorage.setItem('wimble.glass', on ? '1' : '0')),
};
export const themeStore = {
  get: async () => attempt(() => localStorage.getItem('wimble.theme')),
  set: async (theme: string) => void attempt(() => localStorage.setItem('wimble.theme', theme)),
};
export const noticeStore = {
  get: async () => attempt(() => localStorage.getItem('wimble.bildirim')),
  dismiss: async () => void attempt(() => localStorage.setItem('wimble.bildirim', '1')),
};
