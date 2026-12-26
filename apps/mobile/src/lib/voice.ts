import type { VoiceGrant } from '@wimble/shared';
import { ConnectionState, Room, RoomEvent, Track, VideoPresets, type LocalVideoTrack, type Participant, type TrackPublication } from 'livekit-client';
import { voicePlatform } from './voicePlatform';

export type VoiceStatus = 'off' | 'connecting' | 'connected' | 'reconnecting' | 'failed';
/** Bir kişinin açık kamerası. stream ve photo yalnızca önizlemede kullanılır. */
export type Cam = {
  mirror: boolean;
  track?: { participant: Participant; publication: TrackPublication; source: Track.Source };
  stream?: MediaStream;
  photo?: string;
};
export type VoiceHandlers = {
  status: (status: VoiceStatus) => void;
  /** Konuşanlar ve 0-1 arası ses düzeyleri. */
  speaking: (levels: Record<string, number>) => void;
  /** Mikrofonu açık olanlar. */
  mics: (userIds: string[]) => void;
  /** Kamerası açık olanlar. */
  cams: (cams: Record<string, Cam>) => void;
};
export type VoiceConnection = { setMic: (on: boolean) => Promise<void>; setCam: (on: boolean) => Promise<void>; flipCam: () => Promise<void>; disconnect: () => Promise<void> };

export async function connectVoice(grant: VoiceGrant, on: VoiceHandlers): Promise<VoiceConnection> {
  await voicePlatform.start();
  const room = new Room({
    // Görüntü yalnızca ekranda göründüğü boyda iner, kimse izlemiyorsa hiç gönderilmez.
    adaptiveStream: true, dynacast: true,
    videoCaptureDefaults: { facingMode: 'user', resolution: VideoPresets.h540.resolution },
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  let leaving = false;
  let facing: 'user' | 'environment' = 'user';

  const report = () => {
    const everyone: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
    const cams: Record<string, Cam> = {};
    for (const p of everyone) {
      const publication = p.getTrackPublication(Track.Source.Camera);
      if (!publication?.track || publication.isMuted) continue;
      cams[p.identity] = { mirror: p === room.localParticipant && facing === 'user', track: { participant: p, publication, source: Track.Source.Camera } };
    }
    on.cams(cams);
    on.mics(everyone.filter((p) => p.isMicrophoneEnabled).map((p) => p.identity));
  };
  room
    .on(RoomEvent.ActiveSpeakersChanged, (list) => on.speaking(Object.fromEntries(list.map((p) => [p.identity, p.audioLevel]))))
    .on(RoomEvent.TrackSubscribed, (track) => { if (track.kind === Track.Kind.Audio) voicePlatform.attach(track); report(); })
    .on(RoomEvent.TrackUnsubscribed, (track) => { if (track.kind === Track.Kind.Audio) voicePlatform.detach(track); report(); })
    .on(RoomEvent.ConnectionStateChanged, (state) => {
      if (state === ConnectionState.Connected) on.status('connected');
      if (state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting) on.status('reconnecting');
    })
    .on(RoomEvent.Disconnected, () => {
      on.speaking({});
      if (!leaving) on.status('failed');
    });
  for (const event of [
    RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.TrackPublished, RoomEvent.TrackUnpublished,
    RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished, RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected,
  ] as const) room.on(event, report);

  const disconnect = async () => {
    if (leaving) return;
    leaving = true;
    await room.disconnect();
    await voicePlatform.stop();
  };
  try {
    await room.connect(grant.url, grant.token);
    // Tarayıcı, dokunuş olmadan ses çalmayı reddederse oda yine açık kalsın.
    await room.startAudio().catch(() => {});
  } catch (error) {
    await disconnect();
    throw error;
  }
  report();
  return {
    setMic: async (enabled) => {
      await room.localParticipant.setMicrophoneEnabled(enabled);
      report();
    },
    setCam: async (enabled) => {
      facing = 'user';
      await room.localParticipant.setCameraEnabled(enabled);
      // Kapatınca yayın da biter; kamera ışığı yanık kalmaz.
      const track = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
      if (!enabled && track) await room.localParticipant.unpublishTrack(track as LocalVideoTrack, true);
      report();
    },
    flipCam: async () => {
      const track = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track as LocalVideoTrack | undefined;
      if (!track) return;
      const next = facing === 'user' ? 'environment' : 'user';
      await track.restartTrack({ facingMode: next, resolution: VideoPresets.h540.resolution });
      facing = next;
      report();
    },
    disconnect,
  };
}
