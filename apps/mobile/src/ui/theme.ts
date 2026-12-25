// Vişne ve fıstık. Vişne "beğendim / asıl düğme" demektir, fıstık yalnızca "canlı ses" için kullanılır.
import type { TextStyle } from 'react-native';

export const color = {
  cherry: '#B3123F',
  cherryEdge: '#7E0A2B',
  cherrySoft: '#FBE3EA',
  pistachio: '#C5DC7E',
  pistachioEdge: '#93AC49',
  pistachioSoft: '#EEF5D8',
  ink: '#2A0A18',
  muted: '#7A5566',
  line: '#F0DAE1',
  ground: '#FDF6F8',
  card: '#FFFFFF',
  /** Sesli oda gece renginde: içeride olduğunu ilk bakışta anlatır. */
  night: '#2A0A18',
  nightRaised: '#431529',
  nightLine: '#5E2540',
  nightMuted: '#D3A9B9',
  gold: '#E8B23A',
  goldEdge: '#B4841B',
} as const;

export const font = {
  display: 'Gabarito_700Bold',
  displayHeavy: 'Gabarito_800ExtraBold',
  label: 'Gabarito_600SemiBold',
  body: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  strong: 'InstrumentSans_600SemiBold',
} as const;

export const type = {
  hero: { fontFamily: font.displayHeavy, fontSize: 44, lineHeight: 46, letterSpacing: -1 },
  title: { fontFamily: font.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.5 },
  heading: { fontFamily: font.display, fontSize: 20, lineHeight: 25, letterSpacing: -0.2 },
  label: { fontFamily: font.label, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: font.body, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: font.strong, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  tiny: { fontFamily: font.strong, fontSize: 12.5, lineHeight: 16 },
} satisfies Record<string, TextStyle>;

export const radius = { s: 12, m: 18, l: 26, pill: 999 } as const;
export const gutter = 20;
