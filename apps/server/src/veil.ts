import { createHash } from 'node:crypto';
import sharp from 'sharp';

// Kilitli beğeninin resmi. Yalnızca bulanıklaştırmak yetmez: ne kadar bulanık olursa olsun renkleri Keşfet'teki
// fotoğrafla karşılaştırılıp kimin olduğu bulunabilir. Bu yüzden fotoğraftan yalnızca altı bölgenin açıklığı ve
// sıcaklığı alınır, çoğu atılır, kalanı her beğenide başka türlü kaydırılır ve herkeste ortak bir insan lekesine eklenir.

const [WIDTH, HEIGHT] = [24, 32];
/** Fotoğraftan kalan pay; bütün resmin ve tek bölgenin rastgele kayması. Değiştirmeden önce test/veil.test.ts'e bak. */
const KEEP = 0.35;
const LIGHT = { all: 40, each: 14 };
const WARMTH = { all: 20, each: 7 };

/** İki sütun, üç satır: ortalamadan ne kadar açık, ne kadar sıcak. */
export type Patches = { light: number; warmth: number }[];

export async function patchesOf(image: Buffer): Promise<Patches> {
  const { data } = await sharp(image).resize(48, 64, { fit: 'cover' }).blur(8).resize(2, 3, { fit: 'fill' })
    .toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return Array.from({ length: 6 }, (_, i) => {
    const [r, g, b] = [data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!];
    return { light: 0.3 * r + 0.59 * g + 0.11 * b - 120, warmth: (r - b) / 2 - 8 };
  });
}

/** Aynı `secret` hep aynı sonucu verir; yoksa liste yenilenerek rastgelelik ortalanıp silinirdi. */
export function scramble(patches: Patches, secret: string): { patches: Patches; shift: number } {
  const bytes = createHash('sha256').update(secret).digest();
  let next = 0;
  /** -1 ile 1 arası. */
  const random = () => bytes[next++]! / 127.5 - 1;
  const mirrored = random() > 0;
  const [light, warmth, shift] = [random() * LIGHT.all, random() * WARMTH.all, random() * 0.06];
  return {
    shift,
    patches: patches.map((_, i) => {
      const from = patches[mirrored ? i ^ 1 : i]!;
      return { light: KEEP * from.light + light + random() * LIGHT.each, warmth: KEEP * from.warmth + warmth + random() * WARMTH.each };
    }),
  };
}

/** Bölgeler arasında kırık çizgi kalmasın. */
const ease = (t: number) => t * t * (3 - 2 * t);
const blob = (x: number, y: number, width: number, height: number) => Math.exp(-((x / width) ** 2 + (y / height) ** 2));

/** Telefon bunu yalnızca büyütür, ayrıca bulanıklaştırmaz: iPhone tarayıcısı bulanıklaştırdığı resmi kartın yuvarlak köşesinden taşırıyor. */
export async function veil(patches: Patches, secret: string): Promise<string> {
  const mixed = scramble(patches, secret);
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let row = 0; row < HEIGHT; row++) for (let column = 0; column < WIDTH; column++) {
    const [x, y] = [(column + 0.5) / WIDTH, (row + 0.5) / HEIGHT];
    const across = ease(Math.min(1, Math.max(0, x * 2 - 0.5)));
    const down = Math.min(2, Math.max(0, y * 3 - 0.5));
    const top = Math.min(1, Math.floor(down));
    const at = (part: 'light' | 'warmth') => {
      const line = (n: number) => mixed.patches[n * 2]![part] * (1 - across) + mixed.patches[n * 2 + 1]![part] * across;
      return line(top) * (1 - ease(down - top)) + line(top + 1) * ease(down - top);
    };
    const side = x - 0.5 - mixed.shift;
    const [hair, face, body] = [blob(side, y - 0.36, 0.3, 0.25), blob(side, y - 0.4, 0.17, 0.16), blob(side, y - 1.02, 0.42, 0.28)];
    const light = 138 - 75 * hair + 98 * face - 35 * body + at('light');
    const warmth = 6 + 8 * hair + 18 * face + at('warmth');
    [light + warmth, light - 2, light - warmth].forEach((value, i) => {
      pixels[(row * WIDTH + column) * 3 + i] = Math.min(255, Math.max(0, value));
    });
  }
  const image = await sharp(pixels, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
    // Telefon küçük resmi basamaklı büyütür; yumuşak geçiş burada hazırlanır.
    .resize(WIDTH * 4, HEIGHT * 4, { fit: 'fill', kernel: 'cubic' }).blur(3).jpeg({ quality: 85, chromaSubsampling: '4:4:4' }).toBuffer();
  return `data:image/jpeg;base64,${image.toString('base64')}`;
}
