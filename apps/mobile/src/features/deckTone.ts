import { createContext } from 'react';
import type { Tone } from '@/ui/theme';

/** Keşfet, en üstteki kişinin tonunu alttaki menüye bununla bildirir. */
export const DeckTone = createContext<(tone: Tone) => void>(() => {});
