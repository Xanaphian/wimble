import { useId } from 'react';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

/** Beğeninin kalbi: dolgun, üstü ışık alan kırmızı. Uygulamadaki tek canlı renk budur. */
export function RedHeart({ size }: { size: number }) {
  const id = `kalp${useId().replace(/\W/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FF7788" />
          <Stop offset="0.42" stopColor="#FF3D55" />
          <Stop offset="1" stopColor="#E51C36" />
        </LinearGradient>
      </Defs>
      <Path fill={`url(#${id})`} d="M12 5.35C10.75 3.65 8.95 2.7 7.05 2.7C3.85 2.7 1.4 5.2 1.4 8.45C1.4 11.1 2.85 13.35 5.1 15.65L10.1 20.75C11.2 21.85 12.8 21.85 13.9 20.75L18.9 15.65C21.15 13.35 22.6 11.1 22.6 8.45C22.6 5.2 20.15 2.7 16.95 2.7C15.05 2.7 13.25 3.65 12 5.35Z" />
    </Svg>
  );
}
