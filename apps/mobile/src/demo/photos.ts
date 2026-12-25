import { Asset } from 'expo-asset';

// Metro dosyaları yalnızca açık yazılmış yollardan bulur.
const files: Record<string, [number, number]> = {
  defne: [require('@wimble/demo/photos/defne-1.jpg'), require('@wimble/demo/photos/defne-2.jpg')],
  kerem: [require('@wimble/demo/photos/kerem-1.jpg'), require('@wimble/demo/photos/kerem-2.jpg')],
  zeynep: [require('@wimble/demo/photos/zeynep-1.jpg'), require('@wimble/demo/photos/zeynep-2.jpg')],
  mert: [require('@wimble/demo/photos/mert-1.jpg'), require('@wimble/demo/photos/mert-2.jpg')],
  elif: [require('@wimble/demo/photos/elif-1.jpg'), require('@wimble/demo/photos/elif-2.jpg')],
  ozan: [require('@wimble/demo/photos/ozan-1.jpg'), require('@wimble/demo/photos/ozan-2.jpg')],
  ipek: [require('@wimble/demo/photos/ipek-1.jpg'), require('@wimble/demo/photos/ipek-2.jpg')],
  baran: [require('@wimble/demo/photos/baran-1.jpg'), require('@wimble/demo/photos/baran-2.jpg')],
  selin: [require('@wimble/demo/photos/selin-1.jpg'), require('@wimble/demo/photos/selin-2.jpg')],
  deniz: [require('@wimble/demo/photos/deniz-1.jpg'), require('@wimble/demo/photos/deniz-2.jpg')],
  misafir: [require('@wimble/demo/photos/misafir-1.jpg'), require('@wimble/demo/photos/misafir-2.jpg')],
};
/** Renk, sunucudaki gibi adresin sonunda taşınır. */
export const demoPhotos = (name: string, hue: number | null) => files[name]!.map((file) => Asset.fromModule(file).uri + (hue === null ? '' : `#.h${hue}.jpg`));
