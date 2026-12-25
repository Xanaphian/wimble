import { Legal } from '@/features/Legal';

export default function Privacy() {
  return (
    <Legal title="Gizlilik Politikası" sections={[
      ['Hangi bilgileri tutuyoruz?', 'Giriş için telefon numaranı ya da Apple veya Google hesabının kimlik numarasını, ayrıca profiline yazdıklarını, fotoğraflarını, beğenilerini ve mesajlarını tutuyoruz. Apple veya Google’dan adını ya da e-postanı kaydetmiyoruz.'],
      ['Konum', 'Telefonunun konumunu almıyoruz. Uzaklık, seçtiğin semtin merkezinden hesaplanır.'],
      ['Ses', 'Odalardaki sesi kaydetmiyoruz. Odaya yazılanlar, şikâyetler incelenebilsin diye oda kapandıktan sonra da saklanır.'],
      ['Hızlı giriş', 'Yüzün ve parmak izin cihazından çıkmaz. Bize yalnızca cihazının ürettiği açık anahtar gelir.'],
      ['Başkaları ne görür?', 'Adın, yaşın, semtin, fotoğrafların ve profil cevapların görünür. Numaran görünmez.'],
      ['Silmek', 'Hesabını sildiğinde fotoğrafların, eşleşmelerin, sohbetlerin ve odalara yazdıkların hemen silinir. Hakkında açılmış şikâyetlerin kaydı durabilir.'],
    ]} />
  );
}
