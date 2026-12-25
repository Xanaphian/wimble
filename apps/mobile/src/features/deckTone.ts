import { createContext } from 'react';
import type { Tone } from '@/ui/theme';
import type { Blend } from '@/ui/tone';

export type Deck = { tone: Tone; blend?: Blend };
/** Keşfet, en üstteki kişinin tonunu alttaki menüye bununla bildirir. */
export const DeckTone = createContext<(deck: Deck | null) => void>(() => {});
