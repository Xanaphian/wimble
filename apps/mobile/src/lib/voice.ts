import type { VoiceGrant } from '@wimble/shared';
import { ConnectionState, Room, RoomEvent, Track, type Participant } from 'livekit-client';
import { voicePlatform } from './voicePlatform';

export type VoiceStatus = 'off' | 'connecting' | 'connected' | 'reconnecting' | 'failed';
export type VoiceHandlers = {
  status: (status: VoiceStatus) => void;
  /** Konuşanlar ve 0-1 arası ses düzeyleri. */
  speaking: (levels: Record<string, number>) => void;
  /** Mikrofonu açık olanlar. */
  mics: (userIds: string[]) => void;
};
export type VoiceConnection = { setMic: (on: boolean) => Promise<void>; disconnect: () => Promise<void> };

export async function connectVoice(grant: VoiceGrant, on: VoiceHandlers): Promise<VoiceConnection> {
  await voicePlatform.start();
  const room = new Room({ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  let leaving = false;

  const reportMics = () => {
    const everyone: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
    on.mics(everyone.filter((p) => p.isMicrophoneEnabled).map((p) => p.identity));
  };
  room
    .on(RoomEvent.ActiveSpeakersChanged, (list) => on.speaking(Object.fromEntries(list.map((p) => [p.identity, p.audioLevel]))))
    .on(RoomEvent.TrackSubscribed, (track) => { if (track.kind === Track.Kind.Audio) voicePlatform.attach(track); })
    .on(RoomEvent.TrackUnsubscribed, (track) => voicePlatform.detach(track))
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
  ] as const) room.on(event, reportMics);

  const disconnect = async () => {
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
  reportMics();
  return {
    setMic: async (enabled) => {
      await room.localParticipant.setMicrophoneEnabled(enabled);
      reportMics();
    },
    disconnect,
  };
}
