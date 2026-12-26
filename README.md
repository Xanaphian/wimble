# Wimble

Kaydırarak ya da bir masaya oturup konuşarak tanışılan flört uygulaması. Farkı, kullanıcıların açtığı sesli, yazılı ve isteyene kameralı odalar.

| Klasör | Ne var |
| --- | --- |
| `apps/mobile` | iOS, Android ve web uygulaması (Expo, React Native) |
| `apps/server` | API ve canlı bağlantı (Fastify, WebSocket, PostgreSQL) |
| `packages/shared` | Ortak kurallar, listeler ve API tipleri |
| `packages/demo` | Uydurma kişiler, yapay zekâ üretimi yüzler ve odalar |

Oda kuralları (kişi sayısı, süre) tek yerde: `packages/shared/src/index.ts` içindeki `ROOM_RULES`. Beğenenleri açma hakkı `REVEAL`, iki kişilik masa `PAIR_TABLE`, paketler `PLUS_PACKS`.

## Çalıştırma

Gerekenler: Node 22, PostgreSQL 16 ve sesli odalar için [LiveKit sunucusu](https://docs.livekit.io/home/self-hosting/local/).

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

`node build-preview.mjs onizleme.html` (`apps/mobile` içinde) her şeyi tek HTML dosyasına koyar. Kişiler uydurmadır, ses ve başkalarının kamerası yalnızca canlandırılır.

## Kontroller

```sh
npm run typecheck
npm test        # wimble_test veritabanını kullanır, TEST_DATABASE_URL ile değişir
```

## Yayına çıkmadan önce

- **Apple ile giriş:** Apple Developer hesabında `app.wimble` kimliğine "Sign in with Apple" açılmalı, sunucuda `APPLE_CLIENT_IDS=app.wimble` olmalı. Yalnızca iPhone'da çalışır. Apple, hesap silinince Apple bağlantısının da iptal edilmesini ister; bu henüz yok.
- **Google ile giriş:** Google Cloud'da web, iOS ve Android istemcileri açılmalı (Android'de özel adres şeması izinli). Kimlikler uygulamaya `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, sunucuya `GOOGLE_CLIENT_IDS` ile verilir.
- **Hızlı giriş:** Bir alan adı gerekir. Alan adı `PASSKEY_DOMAIN` ve `PASSKEY_ORIGINS` ile verilir; telefonda çalışması için aynı alan adında Apple ve Android ilişkilendirme dosyaları ile `app.json` içinde `associatedDomains` olmalı.
- `kosullar.tsx` ve `gizlilik.tsx` taslaktır; bir hukukçu görmeli.

- `apps/server/src/main.ts` içindeki `sendCode` gerçek bir SMS sağlayıcısına bağlanmalı. Bağlanana kadar sunucu `NODE_ENV=production` ile açılmaz.
- LiveKit webhook adresi `https://<sunucu>/livekit/webhook` olmalı; masadan çıkarılan birinin sese geri dönmesini bu engeller.
- Fotoğraflar şimdilik sunucunun diskinde. Birden fazla sunucuda ortak depo, canlı olaylar için de ortak bir dağıtım gerekir.
- **Yönetim sayfası:** şikâyet, itiraz, selfie ve fotoğraf başvurularına `https://<sunucu>/yonetim` adresinden bakılır. Yayında `ADMIN_KEY` ile uzun, rastgele bir anahtar verilmeli; verilmezse sayfa kapalıdır. Fotoğraf başvurusunun sonucu başvurana elle yazılır, e-posta gönderimi yok.
- **SMS metni:** `sendCode` üçüncü olarak numarayı kapatma bağlantısını alır, mesaja eklenmeli. Bağlantının doğru çıkması için `PUBLIC_URL` sunucunun dış adresi olmalı.
- **Ödeme:** `POST /me/plus` yayında 503 döner. App Store ve Google Play'in yenilenmeyen satın alması bağlanınca doğrulama orada yapılacak, fiyatlar da orada belirlenecek.
- **Bildirimler:** Kod hazır, gönderim Expo'nun bildirim servisinden geçer. Telefona ulaşması için:
  1. `apps/mobile` içinde `npx eas-cli@latest init`: Expo hesabına bağlar ve proje kimliğini `app.json`'a yazar. Kimlik yoksa uygulama izin istemez.
  2. iPhone: Apple Developer hesabıyla `npx eas-cli@latest credentials` içinden bildirim anahtarı (APNs) oluşturulur.
  3. Android: Firebase projesinden `google-services.json` alınıp `app.json` içinde `android.googleServicesFile` ile gösterilir, FCM V1 hizmet anahtarı aynı `credentials` komutuyla yüklenir.
  4. Yeni bir geliştirme derlemesi alınır. Expo'da "enhanced push security" açılırsa anahtar sunucuya `EXPO_ACCESS_TOKEN` ile verilir.

  Ne zaman ne gönderildiği `apps/server/src/notices.ts` içinde, kapatılabilen türler `NOTICE_KINDS` içinde.
