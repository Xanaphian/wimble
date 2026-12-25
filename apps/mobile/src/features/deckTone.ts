import { createContext } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGlass } from '@/lib/appearance';
import { useRoom } from '@/lib/room';
import type { Tone } from '@/ui/theme';
import type { Blend } from '@/ui/tone';

export type Deck = { tone: Tone; blend?: Blend };
/** Cam görünümde alt menü kartın üstünde yüzer; içerik onun arkasından geçer. */
const barHeight = (bottom: number, inRoom: boolean) => 58 + Math.max(bottom - 8, 10) + (inRoom ? 66 : 0);

/** Cam görünümde ekranların altta bırakacağı pay; düz görünümde sıfır. */
export function useLift() {
  const { bottom } = useSafeAreaInsets();
  const { room } = useRoom();
  return useGlass() ? barHeight(bottom, !!room) : 0;
}

/** Keşfet, en üstteki kişinin tonunu alttaki menüye bununla bildirir. */
export const DeckTone = createContext<(deck: Deck | null) => void>(() => {});
