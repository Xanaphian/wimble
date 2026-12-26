import { LIMITS } from '@wimble/shared';
import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { api } from '@/lib/api';
import { stopListening } from '@/lib/listen';
import { useRoom } from '@/lib/room';
import { useMe, useSession } from '@/lib/session';
import { Button } from '@/ui/Button';
import { Dial } from '@/ui/Dial';
import { Check, Mic, Trash2 } from '@/ui/icons';
import { useAttempt, useOverlay } from '@/ui/Overlay';
import { Section } from '@/ui/forms';
import { Panel } from '@/ui/Panel';
import { FormScreen, goBack } from '@/ui/Screen';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/Txt';
import { useIntro } from '@/features/VoiceIntro';

/** Konuşma için tek kanal yeter. Sunucu yine de tek biçime çevirir. */
const FORMAT: RecordingOptions = {
  extension: '.m4a', sampleRate: 44100, numberOfChannels: 1, bitRate: 96000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH },
  web: { mimeType: 'audio/webm', bitsPerSecond: 96000 },
};
const IDEAS = ['Bugün seni ne güldürdü?', 'Boş bir pazar günün nasıl geçer?', 'Seninle ilk kez buluşan biri neye şaşırır?'];
const MAX = LIMITS.introMaxSeconds;
const quiet = { playsInSilentMode: true, allowsRecording: false } as const;

/** Sesli tanıtımı kaydeder, dinletir, profile ekler. Beğenilmeyen kayıt sunucuya hiç gitmez. */
export default function VoiceIntroScreen() {
  const me = useMe();
  const { setMe } = useSession();
  const { room } = useRoom();
  const { toast, sheet } = useOverlay();
  const attempt = useAttempt();
  const recorder = useAudioRecorder(FORMAT);
  const [phase, setPhase] = useState<'idle' | 'opening' | 'recording' | 'saving'>('idle');
  const [time, setTime] = useState(0);
  const [draft, setDraft] = useState<{ url: string; seconds: number } | null>(null);
  const shown = draft ?? me.voiceIntro;
  const player = useIntro(shown);
  const seated = !!room;

  /** Süren kaydın başladığı an. Kayıt yokken boş. */
  const since = useRef<number | null>(null);
  const gone = useRef(false);
  const last = useRef<string | null>(null);

  const end = useCallback(async (keep: boolean) => {
    if (since.current === null) return;
    const seconds = Math.min(MAX, (Date.now() - since.current) / 1000);
    since.current = null;
    // Ekrandan çıkarken ya da telefon çalınca kaydedici çoktan kapanmış olabilir.
    await Promise.resolve().then(() => recorder.stop()).catch(() => {});
    // Kayıt kipi açık kalırsa telefon sesi kulaklık hoparlöründen çalar.
    await setAudioModeAsync(quiet).catch(() => {});
    if (gone.current) return;
    setPhase('idle');
    if (!keep) return;
    if (seconds < LIMITS.introMinSeconds) return toast(`Biraz kısa oldu. En az ${LIMITS.introMinSeconds} saniye konuş.`);
    if (!recorder.uri || recorder.uri === last.current) return toast('Kayıt tamamlanamadı. Yeniden dene.');
    last.current = recorder.uri;
    setDraft({ url: recorder.uri, seconds: Math.round(seconds) });
  }, [recorder, toast]);

  const start = async () => {
    if (phase !== 'idle') return;
    if (seated) return toast('Masadayken kayıt yapılamaz. Önce masadan kalk.');
    stopListening();
    setPhase('opening');
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        setPhase('idle');
        return toast('Mikrofona ulaşılamadı. Ayarlardan Wimble için mikrofon iznini aç.');
      }
      await setAudioModeAsync({ ...quiet, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      since.current = Date.now();
      // İzin sorulurken ekrandan çıkıldıysa mikrofon açık kalmasın.
      if (gone.current) return void end(false);
      setTime(0);
      setPhase('recording');
    } catch {
      since.current = null;
      void setAudioModeAsync(quiet).catch(() => {});
      if (gone.current) return;
      setPhase('idle');
      toast('Mikrofon açılamadı. Yeniden dene.');
    }
  };

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(() => {
      if (since.current === null) return;
      const passed = (Date.now() - since.current) / 1000;
      setTime(Math.min(MAX, passed));
      // Süre doldu ya da telefon çalınca sistem kaydı kesti.
      if (passed >= MAX || (passed > 1 && !recorder.isRecording)) void end(true);
    }, 100);
    const app = AppState.addEventListener('change', (state) => { if (state === 'background') void end(true); });
    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, [phase, recorder, end]);
  // Kayıt sürerken gelen bir bildirimle başka ekrana geçilebilir ya da masaya oturulabilir.
  const focused = useIsFocused();
  useEffect(() => { if (seated || !focused) void end(false); }, [seated, focused, end]);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      void end(false);
    };
  }, [end]);

  const save = async () => {
    if (!draft) return;
    stopListening();
    setPhase('saving');
    const next = await attempt(() => api.saveIntro(draft));
    if (gone.current) return;
    setPhase('idle');
    if (!next) return;
    setMe(next);
    setDraft(null);
    toast('Sesli tanıtımın profilinde.');
  };
  const remove = () => sheet({
    title: 'Sesli tanıtımın silinsin mi?', text: 'Profilinden hemen kalkar, kayıt bizde de durmaz.',
    actions: [{ label: 'Kaydı sil', icon: Trash2, danger: true, onPress: () => attempt(async () => setMe(await api.removeIntro())) }],
  });

  const leave = () => {
    if (!draft) return goBack();
    sheet({
      title: 'Kaydın profiline eklenmedi', text: 'Şimdi çıkarsan bu kayıt silinir.',
      actions: [{ label: 'Profiline ekle', icon: Check, onPress: () => void save() }, { label: 'Eklemeden çık', danger: true, onPress: () => goBack() }],
    });
  };

  const recording = phase === 'recording';
  const busy = phase === 'opening' || phase === 'saving';
  const [title, note] = recording ? [`${Math.floor(time)} saniye`, time >= MAX - 5 ? 'Toparla, süre doluyor.' : 'Bitince düğmeye dokun.']
    : draft ? ['Kaydın hazır', 'Dinle, içine sindiyse profiline ekle.']
      : me.voiceIntro ? ['Profilinde duruyor', `${me.voiceIntro.seconds} saniye. Dinlemek için dokun.`]
        : ['Kendini sesinle anlat', `${LIMITS.introMinSeconds} ile ${MAX} saniye arası. Dokun ve konuş.`];
  return (
    <FormScreen title="Sesli tanıtım" note="Fotoğrafının altındaki düğmeye dokunan herkes dinler." onBack={leave}>
      <Panel style={{ gap: 16 }}>
        <View style={styles.row}>
          {recording ? <Dial mark="stop" progress={time / MAX} label="Kaydı bitir" onPress={() => void end(true)} />
            : shown ? <Dial mark={player.mark} progress={player.progress} label={player.mark === 'play' ? 'Kaydını dinle' : 'Sesi durdur'} disabled={busy} onPress={player.toggle} />
              : <Dial mark={phase === 'opening' ? 'busy' : 'record'} label="Kaydı başlat" onPress={() => void start()} />}
          <View style={{ flex: 1, gap: 2 }} accessibilityLiveRegion={recording ? 'none' : 'polite'}>
            <Txt v="heading">{title}</Txt>
            <Txt v="small" c={color.muted}>{note}</Txt>
          </View>
        </View>
        {recording && <Button title="Vazgeç" kind="quiet" height={48} onPress={() => void end(false)} />}
        {!recording && draft && (
          <View style={styles.actions}>
            <Button title="Yeniden kaydet" kind="quiet" icon={Mic} height={48} disabled={busy} style={{ flex: 1 }} onPress={() => void start()} />
            <Button title="Ekle" icon={Check} height={48} busy={phase === 'saving'} disabled={busy} style={{ flex: 0.7 }} onPress={() => void save()} />
          </View>
        )}
        {!recording && !draft && me.voiceIntro && (
          <View style={styles.actions}>
            <Button title="Yeniden kaydet" kind="quiet" icon={Mic} height={48} busy={phase === 'opening'} style={{ flex: 1 }} onPress={() => void start()} />
            <Button title="Sil" kind="quiet" icon={Trash2} height={48} disabled={busy} style={{ flex: 0.7 }} onPress={remove} />
          </View>
        )}
      </Panel>
      {!me.voiceIntro && !draft && (
        <Section title="Ne söylesem?" note="Takılırsan şunlardan biriyle başla.">
          <View style={{ gap: 10 }}>{IDEAS.map((idea) => <Txt key={idea} style={{ fontSize: 19, lineHeight: 26 }}>{idea}</Txt>)}</View>
        </Section>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  actions: { flexDirection: 'row', gap: 10 },
});
