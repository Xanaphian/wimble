export function shortTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return 'şimdi';
  if (minutes < 60) return `${minutes} dk`;
  if (date.toDateString() === now.toDateString()) return clock(iso);
  const days = Math.floor(minutes / 1440);
  return days < 7 ? date.toLocaleDateString('tr-TR', { weekday: 'short' }) : date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
/** "14:05", dün ve öncesi için "dün 14:05", "12 Ara 14:05" */
export function when(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (date.toDateString() === now.toDateString()) return clock(iso);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return `${date.toDateString() === yesterday.toDateString() ? 'dün' : date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} ${clock(iso)}`;
}
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

export function closesIn(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60_000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} sa kaldı` : `${minutes} dk kaldı`;
}
export const distance = (km: number) => (km < 1 ? 'Çok yakınında' : `${km} km uzakta`);

/** "3 sa 12 dk", "8 dk" */
export function timeUntil(iso: string, now = Date.now()): string {
  const minutes = Math.max(1, Math.ceil((new Date(iso).getTime() - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours} sa`, minutes % 60 && `${minutes % 60} dk`].filter(Boolean).join(' ');
}
/** "9:04" */
export function countdown(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((new Date(iso).getTime() - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
export const longDate = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });

/** "Moda’da", "Beşiktaş’ta", "İzmir’de" */
export function placeIn(label: string): string {
  const back = /[aıouâ]/i.test(label.toLocaleLowerCase('tr').match(/[aıoueiöüâ]/g)?.at(-1) ?? 'e');
  return `${label}’${/[fstkçşhp]$/i.test(label) ? 't' : 'd'}${back ? 'a' : 'e'}`;
}
/** "Moda’dasınız", "İzmir’desiniz" */
export const bothIn = (label: string) => `${placeIn(label)}${placeIn(label).endsWith('a') ? 'sınız' : 'siniz'}`;
