import { AudioSession, registerGlobals } from '@livekit/react-native';
import type { RemoteTrack } from 'livekit-client';

let registered = false;
export const voicePlatform = {
  async start() {
    if (!registered) registerGlobals();
    registered = true;
    await AudioSession.startAudioSession();
  },
  async stop() {
    await AudioSession.stopAudioSession();
  },
  // Telefonda gelen ses kendiliğinden çalar.
  attach(_track: RemoteTrack) {},
  detach(_track: RemoteTrack) {},
};
