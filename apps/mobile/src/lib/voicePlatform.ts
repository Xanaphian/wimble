import { AudioSession, registerGlobals } from '@livekit/react-native';
import type { RemoteTrack } from 'livekit-client';

let registered = false;
/** Oda değiştirirken yeni bağlantı eskisi kapanmadan açılır; ses oturumu son kullanan bitince kapanır. */
let users = 0;
export const voicePlatform = {
  async start() {
    if (!registered) registerGlobals();
    registered = true;
    users++;
    try {
      await AudioSession.startAudioSession();
    } catch (error) {
      users--;
      throw error;
    }
  },
  async stop() {
    if (--users === 0) await AudioSession.stopAudioSession();
  },
  // Telefonda gelen ses kendiliğinden çalar.
  attach(_track: RemoteTrack) {},
  detach(_track: RemoteTrack) {},
};
