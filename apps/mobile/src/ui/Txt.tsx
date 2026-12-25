import { Text, type TextProps } from 'react-native';
import { color, type as styles } from './theme';

type Props = TextProps & { v?: keyof typeof styles; c?: string; center?: boolean };

export function Txt({ v = 'body', c = color.ink, center, style, ...rest }: Props) {
  return (
    <Text
      maxFontSizeMultiplier={1.4}
      accessibilityRole={v === 'title' || v === 'hero' || v === 'heading' ? 'header' : undefined}
      {...rest}
      style={[styles[v], { color: c }, center && { textAlign: 'center' }, style]}
    />
  );
}
