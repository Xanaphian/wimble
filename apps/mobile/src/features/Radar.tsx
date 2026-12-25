import { DISTRICTS, type DistrictId } from '@wimble/shared';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, G, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { haptic } from '@/ui/haptics';
import { Avatar } from '@/ui/Photo';
import { color, font } from '@/ui/theme';
import { Fade } from '@/ui/tone';

const RINGS = [10, 25, 50, 100];
const FACE = 58;

/** Yakındaki semtler ortada sıkışmasın diye uzaklık doğrusal değil, uzadıkça daralarak çizilir. */
const bend = (km: number) => (km / 100) ** 0.42;

/** Semtin ortasında sen, çevrende gerçek yön ve uzaklıklarıyla semtler. Halkanın tutamağı çekilince alan büyür. */
export function Radar({ width, height, top, district, photo, name, km, min, step, onChange }: {
  width: number; height: number; /** Saat ve pilin altında kalan pay. */ top: number; district: DistrictId; photo: string | null; name: string; km: number; min: number; step: number; onChange: (km: number) => void;
}) {
  const mid = { x: width / 2, y: top + (height - top) / 2 };
  const full = width * 0.5;
  const home = DISTRICTS.find((d) => d.id === district)!;
  const range = bend(km) * full;
  const spots = DISTRICTS.filter((d) => d.id !== district).map((d) => {
    const east = (d.lng - home.lng) * 111.3 * Math.cos((home.lat * Math.PI) / 180);
    const north = (d.lat - home.lat) * 111.3;
    const away = Math.hypot(east, north);
    const r = Math.max(FACE / 2 + 12, bend(away) * full);
    return { ...d, away, x: mid.x + (east / away) * r, y: mid.y - (north / away) * r };
  }).filter((s) => s.x > 12 && s.x < width - 12 && s.y > top + 12 && s.y < height - 12);

  // Üst üste binen adlar yazılmaz; uzaktaki semt önceliklidir, ortası zaten kalabalık.
  const placed: { x: number; y: number; w: number }[] = [];
  const named = new Set([...spots].sort((a, b) => b.away - a.away).filter((s) => {
    const w = s.label.length * 6.6 + 10;
    const y = s.y - 10;
    const x = s.x;
    const hits = placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 && Math.abs(p.y - y) < 20)
      || (Math.abs(x - mid.x) < (FACE + w) / 2 && Math.abs(y - mid.y) < FACE / 2 + 8)
      || x - w / 2 < 4 || x + w / 2 > width - 4
      || spots.some((o) => o.id !== s.id && Math.abs(o.x - x) < w / 2 && Math.abs(o.y - y + 3) < 9);
    if (!hits) placed.push({ x, y, w });
    return !hits;
  }).map((s) => s.id));

  const start = useRef(0);
  const pan = Gesture.Pan().runOnJS(true).hitSlop(10).activeOffsetX([-3, 3])
    .onBegin(() => { start.current = range; })
    .onUpdate((e) => {
      const next = Math.max(0, Math.min(1, (start.current + e.translationX) / full)) ** (1 / 0.42) * 100;
      const n = Math.max(min, Math.min(100, Math.round(next / step) * step));
      if (n !== km) { haptic.select(); onChange(n); }
    });
  const handle = Math.min(mid.x + range, width - 24);
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="alan" gradientUnits="userSpaceOnUse" cx={mid.x} cy={mid.y} fx={mid.x} fy={mid.y} r={range}>
            <Stop offset="0" stopColor={color.accent} stopOpacity={0.1} />
            <Stop offset="1" stopColor={color.accent} stopOpacity={0.34} />
          </RadialGradient>
        </Defs>
        {RINGS.map((k) => <Circle key={k} cx={mid.x} cy={mid.y} r={bend(k) * full} fill="none" stroke={color.line} strokeOpacity={0.6} strokeWidth={1} strokeDasharray={[2, 6]} />)}
        <Circle cx={mid.x} cy={mid.y} r={range} fill="url(#alan)" stroke={color.accent} strokeWidth={2} />
        {spots.map((s) => {
          const inside = s.away <= km;
          return (
            <G key={s.id}>
              <Circle cx={s.x} cy={s.y} r={inside ? 5 : 3.5} fill={inside ? color.ink : color.muted} fillOpacity={inside ? 1 : 0.6} />
              {named.has(s.id) && <SvgText x={s.x} y={s.y - 10} textAnchor="middle" fontFamily={font.strong} fontSize={12.5} fill={inside ? color.ink : color.muted}>{s.label}</SvgText>}
            </G>
          );
        })}
      </Svg>
      <Fade height={36} color={color.ground} />
      <View style={{ position: 'absolute', left: mid.x - FACE / 2, top: mid.y - FACE / 2 }} pointerEvents="none"><Avatar url={photo} name={name} size={FACE} border={color.ink} /></View>
      <GestureDetector gesture={pan}>
        {/* Kaydırıcı aynı işi ekran okuyucuyla da yapar. */}
        <View aria-hidden style={{ position: 'absolute', left: handle - 22, top: mid.y - 22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color.accent, borderWidth: 4, borderColor: color.ink }} />
        </View>
      </GestureDetector>
    </View>
  );
}
