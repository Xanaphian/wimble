import { createContext } from 'react';
import type { Tone } from '@/ui/theme';
import type { Blend } from '@/ui/tone';

export type Deck = { tone: Tone; blend?: Blend };
/** Cam görünümde alt menü kartın üstünde yüzer; Keşfet düğmelerini bu kadar yukarı alır. */
export const barHeight = (bottom: number, inRoom: boolean) => 58 + Math.max(bottom - 8, 10) + (inRoom ? 63 : 0);

/** Keşfet, en üstteki kişinin tonunu alttaki menüye bununla bildirir. */
export const DeckTone = createContext<(deck: Deck | null) => void>(() => {});
