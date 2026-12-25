import type { RemoteTrack } from 'livekit-client';

export const voicePlatform = {
  async start() {},
  async stop() {},
  attach(track: RemoteTrack) {
    document.body.appendChild(track.attach());
  },
  detach(track: RemoteTrack) {
    track.detach().forEach((element) => element.remove());
  },
};
