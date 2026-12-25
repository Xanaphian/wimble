// Ekran rengini fotoğraftan alır: koyu zemin ve tek bir açık ton, ikisi de aynı renk açısından türer.
// Canlı renk yalnızca kalptir. Fotoğrafsız ekranlar sakin bir gece mavisi kullanır.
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
  return `#${channels.map((v) => {
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(255 * Math.max(0, Math.min(1, s))).toString(16).padStart(2, '0');
  }).join('')}`;
}

/** Aydınlıklar sabit, yalnızca açı değişir; bu yüzden yazı her tonda aynı rahatlıkta okunur. */
const makeTone = (hue: number, k: number) => ({
  ground: oklch(0.185, 0.026 * k, hue),
  card: oklch(0.235, 0.034 * k, hue),
  raised: oklch(0.325, 0.038 * k, hue),
  line: oklch(0.42, 0.04 * k, hue),
  muted: oklch(0.78, 0.028 * k, hue),
  ink: oklch(0.975, 0.006, hue),
  accent: oklch(0.875, 0.05 * k, hue),
  onAccent: oklch(0.21, 0.04 * k, hue),
});
export type Tone = ReturnType<typeof makeTone>;

export const color = { ...makeTone(262, 0.75), heart: '#D93A4C', danger: '#FF9DA3' };

const tones = new Map<number, Tone>();
/** Fotoğraf adresinin sonundaki `.h248.jpg` ekinden ekranın renklerini çıkarır. */
export function toneOf(photo: string | null | undefined): Tone {
  const hue = photo?.slice(-9).match(/\.h(\d{1,3})\.jpg$/)?.[1];
  if (!hue) return color;
  const tone = tones.get(+hue) ?? makeTone(+hue, 1);
  tones.set(+hue, tone);
  return tone;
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

export const radius = { s: 14, m: 20, l: 28, pill: 999 } as const;
export const gutter = 20;
