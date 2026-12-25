import type { VoiceConnection, VoiceHandlers } from '@/lib/voice';
import { demoMe, demoSeats } from './backend';

/** Ses yok: yalnızca kimin konuştuğunu canlandırır. */
export async function demoVoice(roomId: string, on: VoiceHandlers): Promise<VoiceConnection> {
  await new Promise((r) => setTimeout(r, 700));
  let micOn = false;
  let talker: string | null = null;
  let ticks = 0;
  const timer = setInterval(() => {
    const others = demoSeats(roomId).filter((s) => s.userId !== demoMe() && !s.muted).map((s) => s.userId);
    // Her üç kişiden biri yalnızca dinler.
    const open = others.filter((_, i) => i % 3 !== 2);
    on.mics([...open, ...(micOn ? [demoMe()] : [])]);
    if (ticks % 9 === 0) talker = ticks % 36 === 27 ? null : open[Math.floor(Math.random() * open.length)] ?? null;
    if (talker && !others.includes(talker)) talker = null;
    ticks++;
    on.speaking(talker ? { [talker]: 0.2 + Math.random() * 0.5 } : {});
  }, 380);
  return {
    setMic: async (next) => { micOn = next; },
    disconnect: async () => clearInterval(timer),
  };
}
