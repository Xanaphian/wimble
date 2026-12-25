# Wimble

Kaydırarak ya da bir masaya oturup konuşarak tanışılan flört uygulaması. Farkı, kullanıcıların açtığı sesli ve yazılı odalar.

| Klasör | Ne var |
| --- | --- |
| `apps/mobile` | iOS, Android ve web uygulaması (Expo, React Native) |
| `apps/server` | API ve canlı bağlantı (Fastify, WebSocket, PostgreSQL) |
| `packages/shared` | Ortak kurallar, listeler ve API tipleri |
| `packages/demo` | Uydurma kişiler, yapay zekâ üretimi yüzler ve odalar |

Oda kuralları (kişi sayısı, süre) tek yerde: `packages/shared/src/index.ts` içindeki `ROOM_RULES`.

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

`node build-preview.mjs onizleme.html` (`apps/mobile` içinde) her şeyi tek HTML dosyasına koyar. Kişiler uydurmadır, ses yalnızca canlandırılır.

## Kontroller

```sh
npm run typecheck
npm test        # wimble_test veritabanını kullanır, TEST_DATABASE_URL ile değişir
```

## Yayına çıkmadan önce

- `apps/server/src/main.ts` içindeki `sendCode` gerçek bir SMS sağlayıcısına bağlanmalı. Bağlanana kadar sunucu `NODE_ENV=production` ile açılmaz.
- LiveKit webhook adresi `https://<sunucu>/livekit/webhook` olmalı; masadan çıkarılan birinin sese geri dönmesini bu engeller.
- Fotoğraflar şimdilik sunucunun diskinde. Birden fazla sunucuda ortak depo, canlı olaylar için de ortak bir dağıtım gerekir.
- Şikâyetler `reports` tablosunda birikir; yönetim paneli, bildirimler ve selfie doğrulama henüz yok.
