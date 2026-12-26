import { Legal } from '@/features/Legal';

export default function Terms() {
  return (
    <Legal title="Koşullar" sections={[
      ['Kimler kullanabilir?', 'Wimble 18 yaşını doldurmuş kişiler içindir. Doğum tarihini doğru yazman gerekir ve sonradan değiştiremezsin.'],
      ['Profilin', 'Yalnızca sana ait ve paylaşma hakkın olan fotoğrafları yükle, sesli tanıtımda kendi sesinle konuş. Başkasının yerine geçmek yasaktır.'],
      ['Fotoğraf kuralları', 'Çıplaklık, şiddet, çocuk ya da iletişim bilgisi içeren fotoğraflar kaldırılır. Nedenini düzenleme ekranında görürsün.'],
      ['Odalar ve mesajlar', 'Taciz, tehdit, nefret söylemi, para isteme ve cinsel içerik dayatma yasaktır. Odada konuşanları izinsiz kaydetme.'],
      ['Şikâyet ve engelleme', 'Rahatsız eden herkesi profilinden, sohbetten ya da odadan şikâyet edebilir ve engelleyebilirsin. Kurallara uymayan hesaplar kapatılabilir.'],
      ['Ayrılmak', 'Hesabını istediğin zaman Profil ekranından silebilirsin.'],
    ]} />
  );
}
