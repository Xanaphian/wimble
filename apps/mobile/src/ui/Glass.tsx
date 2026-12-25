import { StyleSheet, View } from 'react-native';

/**
 * Bulunduğu kutuyu dolduran cam. Telefonda arkayı bulanıklaştıran bir paket henüz yok; yarı saydam zemin ve ışıklı kenar çizer.
 * `tint` camın rengidir, saydamlığıyla verilir.
 */
export function Glass({ radius, tint = 'transparent' }: { radius: number; tint?: string; /** Arkasından yazı geçen çubuklar: bükmez, iyice buğular. */ frost?: boolean }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: -1, borderRadius: radius, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.36)' }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
    </View>
  );
}

/** Kubbenin arkasındaki fotoğrafı bulanıklaştırır. Telefonda bunun yerini daha yoğun renk tutar. */
export const DomeBlur = (_: { top: number; r: number; width: number; height: number }) => null;
export const canBlur = false;
