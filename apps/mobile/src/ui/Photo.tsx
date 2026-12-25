import { Image } from 'expo-image';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { photoUri } from '@/lib/api';
import { color } from './theme';
import { Txt } from './Txt';

export function Photo({ url, name, style, blur }: { url: string | null; name: string; style?: StyleProp<ViewStyle>; blur?: number }) {
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: color.cherrySoft, alignItems: 'center', justifyContent: 'center' }, style]}>
      {url ? (
        <Image source={{ uri: photoUri(url) }} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition="top" transition={150} blurRadius={blur} accessibilityLabel={name} />
      ) : (
        <Txt v="heading" c={color.cherry}>{name.slice(0, 1)}</Txt>
      )}
    </View>
  );
}

export function Avatar({ url, name, size, border }: { url: string | null; name: string; size: number; border?: string }) {
  return (
    <Photo url={url} name={name} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: border ? 3 : 0, borderColor: border }} />
  );
}
