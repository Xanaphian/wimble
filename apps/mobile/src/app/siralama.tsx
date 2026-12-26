import { View } from 'react-native';
import { FormScreen } from '@/ui/Screen';
import { Txt } from '@/ui/Txt';

const SECTIONS: [heading: string, text: string][] = [
  ['Kim çıkar?', 'Yalnızca iki tarafın da filtrelerine uyan ve onaylanmış en az bir fotoğrafı olan kişiler. Seni son 30 günde geçen biri karşına çıkmaz, senin geçtiğin biri de yeni kimse kalmadıkça dönmez. Eşleşip ayrıldığın kişi bir daha çıkmaz.'],
  ['Sıra neye göre?', 'İkinizin birden beğenip konuşma ihtimaline göre. Ortak ilgi alanları, ne aradığınız, uzaklık, yaş farkı, profilin doluluğu, selfie onayı, aynı masada oturmuş olmanız ve gelen mesajlara yanıt verip vermediğiniz etkiler.'],
  ['Beğenilerinden öğrenir', 'Kaydırdıkça senin neye baktığını öğrenir. Son 300 kaydırman sayılır, eskiler yavaş yavaş unutulur.'],
  ['Herkese yer var', 'Yanıtlayamayacağı kadar beğenisi biriken kişi biraz geriye alınır, yeni katılanlar kollanır. Bir süredir girmeyenler geride kalır.'],
  ['Günün eşleşmesi', 'Her sabah iki kişiyi birbirine en uygun oldukları için eşleştiririz. O gün ikisi de birbirini en üstte görür. Her gün çıkmayabilir.'],
  ['Seni beğenenler', 'Biri seni beğendiyse sırada biraz öne gelebilir, ama bunu sana söylemeyiz. Kim olduğunu Beğenenler’den açabilirsin.'],
  ['Neye bakmıyoruz?', 'Fotoğraflarının içeriğine, semtinin adına, mesajlarında ne yazdığına ve Wimble Plus alıp almadığına. Plus almak seni başkalarının önüne çıkarmaz.'],
  ['Şikâyetler', 'Birden çok kişinin şikâyet ettiği profil, bir insan inceleyene kadar daha az gösterilir. Tek bir şikâyet görünürlüğünü etkilemez.'],
  ['Odalar', 'Konu, masadakilerle uyumun, sohbetin canlılığı, boş sandalye ve uzaklık birlikte sayılır. Kendi odan hep üsttedir.'],
];

/** Sıralamanın açık anlatımı. packages/rank değişirse burası da değişmeli. */
export default function HowItWorks() {
  return (
    <FormScreen title="Sıra nasıl belirleniyor?">
      {SECTIONS.map(([heading, text]) => (
        <View key={heading} style={{ gap: 6 }}>
          <Txt v="heading">{heading}</Txt>
          <Txt>{text}</Txt>
        </View>
      ))}
    </FormScreen>
  );
}
