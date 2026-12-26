# Wimble

Kaydırarak ya da bir masaya oturup konuşarak tanışılan flört uygulaması. Farkı, kullanıcıların açtığı sesli, yazılı ve isteyene kameralı odalar.

| Klasör | Ne var |
| --- | --- |
| `apps/mobile` | iOS, Android ve web uygulaması (Expo, React Native) |
| `apps/server` | API ve canlı bağlantı (Fastify, WebSocket, PostgreSQL) |
| `packages/shared` | Ortak kurallar, listeler ve API tipleri |
| `packages/rank` | Eşleştirme algoritması: Keşfet sırası, günün eşleşmesi, oda sırası |
| `packages/demo` | Uydurma kişiler, yapay zekâ üretimi yüzler ve odalar |

Oda kuralları (kişi sayısı, süre) tek yerde: `packages/shared/src/index.ts` içindeki `ROOM_RULES`. Beğenenleri açma hakkı `REVEAL`, iki kişilik masa `PAIR_TABLE`, paketler `PLUS_PACKS`.

## Çalıştırma

Gerekenler: Node 22, PostgreSQL 16, sesli tanıtımlar için `ffmpeg` ve sesli odalar için [LiveKit sunucusu](https://docs.livekit.io/home/self-hosting/local/).

```sh
npm install
cp apps/server/.env.example apps/server/.env   # veritabanı adresini düzenle
npm run seed                                   # uydurma kişiler ve odalar
livekit-server --dev                           # ayrı bir terminalde
npm run server                                 # ayrı bir terminalde
npm run web                                    # tarayıcıda açar
```

Geliştirmede SMS gönderilmez; giriş kodu ekranda görünür. `npm run seed` yalnızca `+90 500 000 XX XX` numaralı deneme hesaplarını yeniler.

### Telefonda

Sesli odalar yerel kod kullandığı için Expo Go yetmez, geliştirme derlemesi gerekir: `npx expo run:android` ya da `npx expo run:ios` (`apps/mobile` içinde). Telefon ile bilgisayar aynı ağda olmalı ve `LIVEKIT_URL` bilgisayarın ağ adresini göstermeli. API başka bir adresteyse uygulamayı `EXPO_PUBLIC_API_URL` ile başlat.

### Sunucusuz önizleme

`node build-preview.mjs onizleme.html` (`apps/mobile` içinde) her şeyi tek HTML dosyasına koyar. Kişiler uydurmadır; odalardaki ses ve başkalarının kamerası yalnızca canlandırılır, sesli tanıtımları cihazın Türkçe okuma sesi okur.

## Eşleştirme algoritması

Keşfet'te kişi, ikinizin de beğenip konuşma ihtimaline göre sıralanır: senin onu beğenme olasılığın × onun seni beğenme olasılığı × etkin olması × yanıt vermesi × biriken beğenilerinin azlığı.

- **Hesap** `packages/rank` içinde, veritabanı bilmez. Başlangıç ağırlıkları (`DEFAULTS`) ölçüm değil tahmindir; 2.000 kaydırma birikince sunucu her gün gerçek verilerden yenisini hesaplar ve yalnızca daha iyi tahmin ediyorsa kullanır.
- **Veri** `apps/server/src/ranking.ts` içinde. Özetler 5 dakikada bir, günün eşleşmesi her sabah 04.00'te (İstanbul) yenilenir.
- **Gizlilik:** kilitli beğeni ve odadan gelen beğeni sırayı biraz etkiler ama ne listede ne de "Neden karşında?" yazısında belli olur. Cinsiyet eğilimi, semt adı, fotoğraf içeriği, mesaj içeriği ve ödeme sıralamaya girmez.
- **Deneme:** `npm run sim` uydurma bir şehirde eski ve yeni sırayı karşılaştırır. Ağırlık değiştirmeden önce ve sonra çalıştır. `OFF=ogrenme` gibi bir değerle tek bir parçanın etkisi ölçülür.
- **Karne:** `/yonetim` sayfasının altında haftalık beğeni, eşleşme ve sohbet oranları durur. Asıl ölçü iki tarafın da yazdığı eşleşmelerdir.
- Kullanıcıya anlatımı `apps/mobile/src/app/siralama.tsx`; algoritma değişirse o da değişmeli.

## Yerler ve harita

Kişi İstanbul'da semtini ya da ilçesini, en büyük 15 ilde ilçesini, başka yerde ilini seçer. Yalnızca o yerin merkezi saklanır. İstanbul `packages/shared/src/index.ts`, öteki ilçeler `packages/shared/src/counties.ts` içinde, haritalar `apps/mobile/assets/harita` içinde; ikisini de `scripts/harita` üretir (`indir.py`, `ilce.py`, `ciz.py`, uzak harita için `uzak.py`). Yeni bir il eklemek için `ilce.py` içindeki `CITIES` listesine ve `Ground.tsx` içindeki `sheets` listesine yazılır. Veri OpenStreetMap'ten gelir (ODbL), haritadaki kaynak yazısı kalmalı.

## Kontroller

```sh
npm run typecheck
npm test        # wimble_test veritabanını kullanır, TEST_DATABASE_URL ile değişir
```

### Kalabalık denemesi

`apps/server/load` yerel bir veritabanını uydurma kişilerle doldurur ve istekleri ölçer. Veritabanını ve klasörü silip yeniden kurar; bu yüzden adları `_load` ve `-load` ile bitmek zorundadır. Veritabanı kullanıcısı süper kullanıcı olmalı.

```sh
cd apps/server
createdb wimble_load
export DATABASE_URL=postgres://wimble:wimble@localhost:5432/wimble_load UPLOAD_DIR=/tmp/wimble-load
node load/fill.ts 50000   # yaklaşık iki dakika
node load/measure.ts      # istekler
node load/jobs.ts         # arka plan işleri
```

Açık odaların süresi birkaç saatte dolar, sonra ölçmek için yeniden doldurmak gerekir. Çok satıra bakan bir sorguda `has_photo` ve `is_blocked` işlevleri her satır için ayrı bir sorgu çalıştırır; yerine `SHOWS_FACE` ve bir kez toplanan engel listesi kullanılır (`ranking.ts` içinde `GONE`).

## Yayına çıkmadan önce

- **Apple ile giriş:** Apple Developer hesabında `app.wimble` kimliğine "Sign in with Apple" açılmalı, sunucuda `APPLE_CLIENT_IDS=app.wimble` olmalı. Yalnızca iPhone'da çalışır. Apple, hesap silinince Apple bağlantısının da iptal edilmesini ister; bu henüz yok.
- **Google ile giriş:** Google Cloud'da web, iOS ve Android istemcileri açılmalı (Android'de özel adres şeması izinli). Kimlikler uygulamaya `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, sunucuya `GOOGLE_CLIENT_IDS` ile verilir.
- **Hızlı giriş:** Bir alan adı gerekir. Alan adı `PASSKEY_DOMAIN` ve `PASSKEY_ORIGINS` ile verilir; telefonda çalışması için aynı alan adında Apple ve Android ilişkilendirme dosyaları ile `app.json` içinde `associatedDomains` olmalı.
- `kosullar.tsx` ve `gizlilik.tsx` taslaktır; bir hukukçu görmeli.

- `apps/server/src/main.ts` içindeki `sendCode` gerçek bir SMS sağlayıcısına bağlanmalı. Bağlanana kadar sunucu `NODE_ENV=production` ile açılmaz.
- LiveKit webhook adresi `https://<sunucu>/livekit/webhook` olmalı; masadan çıkarılan birinin sese geri dönmesini bu engeller.
- **Sesli tanıtım:** Sunucuda `ffmpeg` kurulu olmalı; her kaydı bütün telefonların çaldığı m4a biçimine çevirir. Yoksa kayıt eklenemez, geri kalan her şey çalışır. Süre sınırı `LIMITS.introMinSeconds` ve `introMaxSeconds`.
- Fotoğraflar ve ses kayıtları şimdilik sunucunun diskinde. Birden fazla sunucuda ortak depo, canlı olaylar için de ortak bir dağıtım gerekir.
- **Yönetim sayfası:** şikâyet, itiraz, selfie ve fotoğraf başvurularına `https://<sunucu>/yonetim` adresinden bakılır. Yayında `ADMIN_KEY` ile en az 24 karakterlik, rastgele bir anahtar verilmeli; verilmezse sayfa kapalıdır. Fotoğraf başvurusunun sonucu başvurana elle yazılır, e-posta gönderimi yok.
- **Vekil sunucu:** Sunucu nginx ya da Cloudflare arkasındaysa `TRUST_PROXY` ile vekilin adresleri verilmeli (aynı makinedeyse `loopback`). Verilmezse bütün kullanıcılar tek adres sayılır ve hız sınırına birlikte takılır.
- **SMS metni:** `sendCode` üçüncü olarak numarayı kapatma bağlantısını alır, mesaja eklenmeli. Bağlantının doğru çıkması için `PUBLIC_URL` sunucunun dış adresi olmalı.
- **Fotoğraf onayı:** yeni fotoğrafı, `/yonetim` sayfasında onaylanana kadar yalnızca sahibi görür; görünen fotoğrafı olmayan kişi Keşfet'e ve Beğenenler'e çıkmaz. Sıraya düzenli bakacak biri olmalı. `PHOTO_REVIEW=after` verilirse fotoğraf hemen görünür, uygun değilse sonradan kaldırılır. `before` iken `ADMIN_KEY` boşsa sunucu açılmaz. Kaldırılan fotoğrafı sahibi nedeniyle birlikte 7 gün görür, sonra dosya silinir.
- **Ödeme:** `POST /me/plus` yayında 503 döner. App Store ve Google Play'in yenilenmeyen satın alması bağlanınca doğrulama orada yapılacak, fiyatlar da orada belirlenecek.
- **Bildirimler:** Kod hazır, gönderim Expo'nun bildirim servisinden geçer. Telefona ulaşması için:
  1. `apps/mobile` içinde `npx eas-cli@latest init`: Expo hesabına bağlar ve proje kimliğini `app.json`'a yazar. Kimlik yoksa uygulama izin istemez.
  2. iPhone: Apple Developer hesabıyla `npx eas-cli@latest credentials` içinden bildirim anahtarı (APNs) oluşturulur.
  3. Android: Firebase projesinden `google-services.json` alınıp `app.json` içinde `android.googleServicesFile` ile gösterilir, FCM V1 hizmet anahtarı aynı `credentials` komutuyla yüklenir.
  4. Yeni bir geliştirme derlemesi alınır. Expo'da "enhanced push security" açılırsa anahtar sunucuya `EXPO_ACCESS_TOKEN` ile verilir.

  Ne zaman ne gönderildiği `apps/server/src/notices.ts` içinde, kapatılabilen türler `NOTICE_KINDS` içinde.
