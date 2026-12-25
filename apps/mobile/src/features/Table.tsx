import type { Seat } from '@wimble/shared';
import { StyleSheet, View } from 'react-native';
import { Avatar } from '@/ui/Photo';
import { color, themed } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

/** i. sandalyenin merkezi. 0. sandalye altta, yani sana en yakın yerde. */
function chair(i: number, count: number, size: number, ring: number) {
  const angle = Math.PI / 2 + (i / count) * 2 * Math.PI;
  return { x: size / 2 + ring * Math.cos(angle), y: size / 2 + ring * Math.sin(angle) };
}

/** Oda kartındaki küçük masa: kim oturuyor, kaç sandalye boş, bir bakışta. */
export function MiniTable({ seats, capacity, size = 104 }: { seats: Seat[]; capacity: number; size?: number }) {
  const seat = size * 0.27;
  const ring = (size - seat) / 2;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={`${capacity} sandalyeden ${seats.length} dolu`}>
      <View style={[styles.disc, { inset: seat * 1.02, borderRadius: size, backgroundColor: color.accent }]}>
        <Txt v="label" c={color.onAccent} style={{ fontSize: 15, lineHeight: 18 }}>{seats.length}/{capacity}</Txt>
      </View>
      {Array.from({ length: capacity }, (_, i) => {
        const { x, y } = chair(i, capacity, size, ring);
        const person = seats[i];
        const place = { position: 'absolute' as const, left: x - seat / 2, top: y - seat / 2 };
        return person
          ? <View key={i} style={place}><Avatar url={person.photo} name={person.name} size={seat} /></View>
          : <View key={i} style={[place, styles.emptyMini, { width: seat, height: seat, borderRadius: seat }]} />;
      })}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  disc: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  emptyMini: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: color.line },
}));
