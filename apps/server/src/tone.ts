import sharp from 'sharp';

/**
 * Fotoğrafın baskın renginin OKLCH açısı (0-359), renksiz fotoğrafta null. Uygulama ekranı bu açıya göre boyar.
 * Açı dosya adında taşınır (`<kimlik>.h248.jpg`), böylece fotoğrafın adresini gören her ekran rengi de bilir.
 */
export async function photoHue(image: Buffer | string): Promise<number | null> {
  const { data } = await sharp(image).resize(48, 64, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const bins = new Float64Array(36);
  let total = 0;
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const chroma = Math.hypot(x, y);
    if (chroma < 0.03) continue;
    const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    // Ten ve saç tonları her portrede var; rengi onlar değil kıyafet ve arka plan belirlesin.
    const weight = hue > 30 && hue < 85 && chroma < 0.15 ? chroma * 0.15 : chroma;
    bins[Math.floor(hue / 10)]! += weight;
    total += weight;
  }
  if (total / (data.length / 3) < 0.004) return null;
  // Komşu dilimlerle yumuşatılır; aynı renk iki dilime bölününce kaybetmesin.
  const smooth = Array.from(bins, (v, i) => v + 0.6 * (bins[(i + 35) % 36]! + bins[(i + 1) % 36]!));
  return smooth.indexOf(Math.max(...smooth)) * 10 + 5;
}

export const photoFile = (id: string, hue: number | null) => (hue === null ? `${id}.jpg` : `${id}.h${hue}.jpg`);

/**
 * Fotoğrafın 64 bitlik parmak izi (dHash): yan yana noktalardan hangisi daha açık? Aynı görsel küçültülse
 * ya da yeniden kaydedilse de birkaç bitten fazlası değişmez. Yüz tanımaz, yalnızca aynı resmi bulur.
 */
export async function fingerprint(image: Buffer): Promise<string> {
  const { data, info } = await sharp(image).resize(9, 8, { fit: 'fill' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += data[(y * 9 + x) * info.channels]! < data[(y * 9 + x + 1) * info.channels]! ? '1' : '0';
  return bits;
}
