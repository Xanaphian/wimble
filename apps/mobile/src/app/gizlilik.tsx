import { Legal } from '@/features/Legal';

export default function Privacy() {
  return (
    <Legal title="Gizlilik Politikası" sections={[
      ['Hangi bilgileri tutuyoruz?', 'Giriş için telefon numaranı ya da Apple veya Google hesabının kimlik numarasını, ayrıca profiline yazdıklarını, fotoğraflarını, beğenilerini ve mesajlarını tutuyoruz. Apple veya Google’dan adını ya da e-postanı kaydetmiyoruz.'],
      ['Öneriler', 'Keşfet sırasını kaydırmalarından, profilinden ve gelen mesajlara yanıt verip vermediğinden hesaplıyoruz. Bu hesap hesabın silinince silinir. Mesajlarının içeriğine bakmıyoruz.'],
      ['Konum', 'Telefonunun konumunu almıyoruz. Uzaklık, seçtiğin semtin, ilçenin ya da şehrin merkezinden hesaplanır.'],
      ['Ses', 'Odalardaki ve iki kişilik masalardaki sesi kaydetmiyoruz. Odaya yazılanlar, şikâyetler incelenebilsin diye oda kapandıktan sonra da saklanır.'],
      ['Sesli tanıtım', 'Profiline sesli tanıtım eklersen kaydı saklarız ve profilini görebilen herkes dinleyebilir. Sesini tanıma ya da kişilik çıkarma için kullanmayız. Kaydı ya da hesabını silince dosya da hemen silinir.'],
      ['Biten sohbetler', 'Eşleşme kaldırılınca sohbet iki taraftan da kalkar. Şikâyet edilebilmesi için bizde 30 gün daha durur, sonra silinir.'],
      ['Şikâyetler', 'Birini şikâyet ettiğinde son yazışmalarınızın bir kopyası incelemeye eklenir. Karar verildikten 180 gün sonra bu kopya silinir.'],
      ['Fotoğraf incelemesi', 'Yüklediğin fotoğraflara bir insan bakar, yüz tanıma yapılmaz. Kurallara uymayan fotoğraf başkalarına gösterilmez ve en geç 7 gün içinde silinir.'],
      ['Selfie', 'Doğrulama için çektiğin selfie’ye bir insan bakar, yüz tanıma yapılmaz. Onaylanınca ya da reddedilince selfie silinir.'],
      ['Para ve bağlantı uyarısı', 'Mesajda IBAN, para isteği ya da bağlantı olup olmadığına yalnızca mesajı alan kişinin telefonunda bakılır.'],
      ['Bildirimler', 'İzin verirsen telefonunun bildirim adresini oturumun açık kaldığı sürece tutarız. Bildirimler Expo’nun, Apple’ın ve Google’ın sunucularından geçer. Mesajın metni yalnızca sen açarsan bildirime eklenir; seni beğenenin kim olduğu hiç yazılmaz.'],
      ['Hızlı giriş', 'Yüzün ve parmak izin cihazından çıkmaz. Bize yalnızca cihazının ürettiği açık anahtar gelir.'],
      ['Başkaları ne görür?', 'Adın, yaşın, seçtiğin semt, ilçe ya da şehir, fotoğrafların, profil cevapların ve eklediysen sesli tanıtımın görünür. Numaran görünmez.'],
      ['Silmek', 'Hesabını sildiğinde fotoğrafların, sesli tanıtımın, eşleşmelerin, sohbetlerin ve odalara yazdıkların hemen silinir. Hakkında açılmış şikâyetlerin kaydı durabilir.'],
    ]} />
  );
}
