export function shortTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return 'şimdi';
  if (minutes < 60) return `${minutes} dk`;
  if (date.toDateString() === now.toDateString()) return clock(iso);
  const days = Math.floor(minutes / 1440);
  return days < 7 ? date.toLocaleDateString('tr-TR', { weekday: 'short' }) : date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

export function closesIn(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60_000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} sa kaldı` : `${minutes} dk kaldı`;
}
export const distance = (km: number) => (km < 1 ? 'Aynı semtte' : `${km} km uzakta`);
