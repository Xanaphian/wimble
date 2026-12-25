import { VideoTrack } from '@livekit/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import type { Cam } from '@/lib/voice';

/** Açık bir kameranın görüntüsü. Kendi ön kameran aynadaki gibi görünür. */
export function CamView({ cam }: { cam: Cam }) {
  if (!cam.track) return null;
  return <VideoTrack trackRef={cam.track as ComponentProps<typeof VideoTrack>['trackRef']} mirror={cam.mirror} objectFit="cover" style={StyleSheet.absoluteFill as object} />;
}
