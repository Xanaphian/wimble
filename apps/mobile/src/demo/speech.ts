import { PEOPLE } from '@wimble/demo';
import type { VoiceIntro } from '@wimble/shared';

const PREFIX = 'konus:';
const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined;
// Tarayıcı sesleri ilk istekten biraz sonra yükler; düğmeye basıldığında hazır olsunlar.
synth?.getVoices();

const secondsOf = (text: string) => Math.round(text.length / 14);
export const demoIntro = (person: number): VoiceIntro => ({ url: `${PREFIX}${person}`, seconds: secondsOf(PEOPLE[person]!.says) });

/** Uydurma kişilerin kaydı yok; sözlerini cihazın Türkçe okuma sesi okur. Cihazda böyle bir ses yoksa yalnızca süre akar. */
export function lineOf(url: string) {
  if (!url.startsWith(PREFIX)) return null;
  const { says, gender } = PEOPLE[Number(url.slice(PREFIX.length))]!;
  return {
    speak(at: (seconds: number) => void, done: () => void) {
      const voice = synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith('tr'));
      const length = secondsOf(says);
      const from = Date.now();
      at(0);
      const timer = setInterval(() => {
        const passed = (Date.now() - from) / 1000;
        if (passed >= (voice ? length * 2 : length)) done();
        else at(Math.min(passed, length));
      }, 100);
      if (synth && voice) {
        const words = new SpeechSynthesisUtterance(says);
        Object.assign(words, { voice, lang: voice.lang, pitch: gender === 'man' ? 0.8 : 1.05, onend: done });
        synth.cancel();
        synth.speak(words);
      }
      return () => {
        clearInterval(timer);
        if (voice) synth?.cancel();
      };
    },
  };
}
