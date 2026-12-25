import Svg, { G, Path, Rect } from 'react-native-svg';

/** Keşfet'in simgesi: üst üste duran iki profil kartı. Seçiliyken öndeki dolar. */
export function DeckIcon({ size, color, fill, strokeWidth }: { size: number; color: string; fill: string; strokeWidth: number }) {
  const line = { stroke: color, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <G transform="rotate(10 13.5 12)"><Rect x={8.6} y={4.6} width={11.4} height={15.4} rx={3} fill={fill} {...line} /></G>
      <Path {...line} d="M7.7 18.7L6.6 18.9A2.8 2.8 0 0 1 3.3 16.6L1.9 8.6A2.8 2.8 0 0 1 4.2 5.4L5.7 5.1" />
    </Svg>
  );
}
