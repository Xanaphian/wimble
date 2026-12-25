import type { Cam, VoiceConnection, VoiceHandlers } from '@/lib/voice';
import { demoMe, demoSeats } from './backend';

/** Ses yok: kimin konuştuğunu ve kimin kamerasının açık olduğunu canlandırır. */
export async function demoVoice(roomId: string, on: VoiceHandlers): Promise<VoiceConnection> {
  await new Promise((r) => setTimeout(r, 700));
  let micOn = false;
  let mine: Cam | null = null;
  let shown = '';
  let talker: string | null = null;
  let ticks = 0;
  const reportCams = () => {
    // Sen kameranı açınca masadan iki kişi de açar; böylece ekran dolu hâliyle görülür.
    const others = mine ? demoSeats(roomId).filter((s) => s.userId !== demoMe() && !s.muted && s.photo).slice(0, 2) : [];
    const key = [mine ? 'ben' : '', ...others.map((s) => s.userId)].join();
    if (key === shown) return;
    shown = key;
    on.cams({ ...(mine && { [demoMe()]: mine }), ...Object.fromEntries(others.map((s) => [s.userId, { mirror: false, photo: s.photo! }])) });
  };
  const timer = setInterval(() => {
    const others = demoSeats(roomId).filter((s) => s.userId !== demoMe() && !s.muted).map((s) => s.userId);
    // Her üç kişiden biri yalnızca dinler.
    const open = others.filter((_, i) => i % 3 !== 2);
    on.mics([...open, ...(micOn ? [demoMe()] : [])]);
    if (ticks % 9 === 0) talker = ticks % 36 === 27 ? null : open[Math.floor(Math.random() * open.length)] ?? null;
    if (talker && !others.includes(talker)) talker = null;
    ticks++;
    on.speaking(talker ? { [talker]: 0.2 + Math.random() * 0.5 } : {});
    reportCams();
  }, 380);
  const stopCam = () => {
    mine?.stream?.getTracks().forEach((t) => t.stop());
    mine = null;
  };
  let closed = false;
  return {
    setMic: async (next) => { micOn = next; },
    setCam: async (next) => {
      stopCam();
      if (next) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
          if (closed) return stream.getTracks().forEach((t) => t.stop());
          mine = { mirror: true, stream };
        } catch {
          // Önizleme sayfası kameraya izin vermeyebilir; yerine profil fotoğrafı durur.
          mine = { mirror: false, photo: demoSeats(roomId).find((s) => s.userId === demoMe())?.photo ?? undefined };
        }
      }
      reportCams();
    },
    flipCam: async () => {},
    disconnect: async () => { closed = true; stopCam(); clearInterval(timer); },
  };
}
