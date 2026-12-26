// Ekran rengini fotoğraftan alır: zemin ve vurgu aynı renk açısından türer, açık ve koyu temada ayrı aydınlıkla.
// Canlı renk yalnızca kalptir. Fotoğrafsız ekranlar sakin bir mavi kullanır.
import type { TextStyle } from 'react-native';

function oklch(l: number, c: number, h: number): string {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channels = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
  // Ekranın gösteremediği canlılık kırpılınca renk kayar; onun yerine doygunluk azaltılır.
  if (c > 0.001 && channels.some((v) => v < -0.0005 || v > 1.0005)) return oklch(l, c * 0.95, h);
  return `#${channels.map((v) => {
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(255 * Math.max(0, Math.min(1, s))).toString(16).padStart(2, '0');
  }).join('')}`;
}

/** `#rrggbb` rengin saydam hali. */
export const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

export type Scheme = 'light' | 'dark';

/** Aydınlıklar sabit, yalnızca açı değişir; bu yüzden yazı her tonda aynı rahatlıkta okunur. */
const makeTone = {
  dark: (hue: number, k: number) => ({
    ground: oklch(0.2, 0.038 * k, hue),
    card: oklch(0.255, 0.05 * k, hue),
    raised: oklch(0.345, 0.054 * k, hue),
    line: oklch(0.44, 0.052 * k, hue),
    muted: oklch(0.79, 0.035 * k, hue),
    ink: oklch(0.975, 0.006, hue),
    accent: oklch(0.865, 0.065 * k, hue),
    /** Beğenince ekranı kaplayan renk. */
    flow: oklch(0.865, 0.065 * k, hue),
    /** Akan rengin derin yanı. */
    flowDeep: oklch(0.72, 0.115 * k, hue),
    onAccent: oklch(0.21, 0.04 * k, hue),
    /** Alt menüde açık olan sekme. */
    chosen: oklch(0.975, 0.006, hue),
    onChosen: oklch(0.21, 0.04 * k, hue),
    /** Kubbenin ışık alan tepesi ve fotoğrafa düşen gölgesi. */
    rim: oklch(0.345, 0.054 * k, hue),
    shade: '#000000',
  }),
  // Zeminler neredeyse beyaz: açık tonlar geniş alanda ten rengine kaçar. Fotoğrafın rengini vurgu taşır.
  light: (hue: number, k: number) => ({
    ground: oklch(0.962, 0.009 * k, hue),
    card: oklch(0.992, 0.003 * k, hue),
    raised: oklch(0.918, 0.018 * k, hue),
    line: oklch(0.84, 0.022 * k, hue),
    muted: oklch(0.47, 0.03 * k, hue),
    ink: oklch(0.22, 0.026 * k, hue),
    accent: oklch(0.51, 0.16 * k, hue),
    flow: oklch(0.86, 0.1 * k, hue),
    flowDeep: oklch(0.75, 0.12 * k, hue),
    onAccent: oklch(0.99, 0.003, hue),
    chosen: '#FFFFFF',
    onChosen: oklch(0.22, 0.026 * k, hue),
    rim: '#FFFFFF',
    shade: oklch(0.32, 0.03 * k, hue),
  }),
};
export type Tone = ReturnType<typeof makeTone.dark>;

const palettes = {
  dark: { ...makeTone.dark(262, 0.7), danger: '#FF9DA3' },
  light: { ...makeTone.light(262, 0.6), danger: '#A81E33' },
};
let scheme: Scheme = 'dark';
/** Yalnızca Appearance çağırır; ardından ekranlar yeniden çizilir. */
export const isLight = () => scheme === 'light';
export const setScheme = (next: Scheme) => { scheme = next; };

/** Fotoğrafsız ekranların renkleri. Değerler o anki temadan okunur, bu yüzden bir değişkene kopyalanıp saklanmaz. */
export const color = new Proxy(palettes.dark, { get: (_, key) => palettes[scheme][key as keyof typeof palettes.dark] });

/** Renk kullanan stiller. Tema değişince bir kez yeniden kurulur. */
export function themed<T extends object>(make: () => T): T {
  const made: Partial<Record<Scheme, T>> = {};
  return new Proxy({} as T, { get: (_, key) => (made[scheme] ??= make())[key as keyof T] });
}

const tones = new Map<string, Tone>();
/** Fotoğraf adresinin sonundaki `.h248.jpg` ekinden ekranın renklerini çıkarır. */
export function toneOf(photo: string | null | undefined): Tone {
  const hue = photo?.slice(-9).match(/\.h(\d{1,3})\.jpg$/)?.[1];
  if (!hue) return palettes[scheme];
  const key = scheme + hue;
  const tone = tones.get(key) ?? makeTone[scheme](+hue, 1);
  tones.set(key, tone);
  return tone;
}

/** Haritanın üstündeki ekranların renkleri: denizle aynı mavi. */
export const seaTone = () => makeTone[scheme](262, 1);

/** Fotoğrafın üstünde duran yazının altındaki koyu ton; açık temada da koyudur. */
export function nightOf(photo: string | null | undefined): Tone {
  const hue = photo?.slice(-9).match(/\.h(\d{1,3})\.jpg$/)?.[1];
  return makeTone.dark(hue ? +hue : 262, hue ? 1 : 0.7);
}

export const font = {
  heavy: 'Figtree_800ExtraBold',
  bold: 'Figtree_700Bold',
  strong: 'Figtree_600SemiBold',
  body: 'Figtree_500Medium',
} as const;

export const type = {
  hero: { fontFamily: font.heavy, fontSize: 46, lineHeight: 50, letterSpacing: -1.7 },
  title: { fontFamily: font.heavy, fontSize: 32, lineHeight: 37, letterSpacing: -1 },
  heading: { fontFamily: font.heavy, fontSize: 21, lineHeight: 26, letterSpacing: -0.5 },
  label: { fontFamily: font.bold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: font.body, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: font.bold, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.strong, fontSize: 14, lineHeight: 19 },
  tiny: { fontFamily: font.bold, fontSize: 12.5, lineHeight: 16 },
} satisfies Record<string, TextStyle>;

/** Kubbeyle aynı kabartma: üst kenar ışık alır, altına gölge düşer. */
export const relief = { boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.18), 0 8px 22px rgba(0,0,0,0.14)' } as const;

export const radius = { s: 14, m: 20, l: 28, pill: 999 } as const;
export const gutter = 20;
