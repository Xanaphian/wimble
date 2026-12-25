import { View } from 'react-native';
import { FormScreen } from '@/ui/Screen';
import { Txt } from '@/ui/Txt';

/** Taslak metinler. Yayından önce bir hukukçu görmeli ve işletme bilgileri eklenmeli. */
export function Legal({ title, sections }: { title: string; sections: [heading: string, text: string][] }) {
  return (
    <FormScreen title={title} note="Taslak metin. Uygulama yayına çıkmadan son hâlini alacak.">
      {sections.map(([heading, text]) => (
        <View key={heading} style={{ gap: 6 }}>
          <Txt v="heading">{heading}</Txt>
          <Txt>{text}</Txt>
        </View>
      ))}
    </FormScreen>
  );
}
