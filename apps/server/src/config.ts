import { resolve } from 'node:path';

const env = process.env;
export const isProduction = env.NODE_ENV === 'production';

function required(name: string, devDefault: string): string {
  const value = env[name];
  if (value) return value;
  if (isProduction) throw new Error(`${name} tanımlı değil`);
  return devDefault;
}

const list = (value: string | undefined) => (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export const config = {
  databaseUrl: required('DATABASE_URL', 'postgres://wimble:wimble@localhost:5432/wimble'),
  port: Number(env.PORT ?? 4000),
  /**
   * Önde duran vekil sunucunun (nginx, Cloudflare) adresleri. Verilmezse vekilin arkasındaki herkes tek adres
   * sayılır ve hız sınırını birlikte doldurur. Yalnızca bu adreslerden gelen X-Forwarded-For'a güvenilir.
   */
  trustProxy: list(env.TRUST_PROXY).length ? list(env.TRUST_PROXY) : false as const,
  /** SMS'teki bağlantılar için sunucunun dışarıdan görünen adresi. */
  publicUrl: required('PUBLIC_URL', 'http://localhost:4000').replace(/\/$/, ''),
  /** Yönetim sayfasının anahtarı. Boşsa sayfa kapalıdır. */
  adminKey: env.ADMIN_KEY ?? (isProduction ? '' : 'yonetim'),
  /**
   * `before`: yeni fotoğrafı onaylanana kadar yalnızca sahibi görür. `after`: hemen görünür, uygun bulunmazsa kaldırılır.
   * İki durumda da her fotoğraf inceleme sırasına girer.
   */
  photoReview: (env.PHOTO_REVIEW === 'after' ? 'after' : 'before') as 'before' | 'after',
  uploadDir: resolve(env.UPLOAD_DIR ?? './uploads'),
  corsOrigins: list(env.CORS_ORIGINS),
  /** Kimlik belgesinin bizim uygulamamız için verildiğini doğrular. Boş olan giriş kapalıdır. */
  clientIds: { apple: list(env.APPLE_CLIENT_IDS), google: list(env.GOOGLE_CLIENT_IDS) },
  passkey: {
    rpId: required('PASSKEY_DOMAIN', 'localhost'),
    origins: list(required('PASSKEY_ORIGINS', 'http://localhost:8081')),
  },
  /** Expo hesabında "enhanced push security" açıldıysa verilen anahtar. Açılmadıysa boş kalır. */
  expoAccessToken: env.EXPO_ACCESS_TOKEN ?? '',
  livekit: {
    url: required('LIVEKIT_URL', 'ws://localhost:7880'),
    apiKey: required('LIVEKIT_API_KEY', 'devkey'),
    apiSecret: required('LIVEKIT_API_SECRET', 'secret'),
  },
};

if (env.PHOTO_REVIEW && !['before', 'after'].includes(env.PHOTO_REVIEW)) throw new Error('PHOTO_REVIEW yalnızca before ya da after olabilir');
// Sayfa herkese açık bir adreste durur; kısa anahtar denenerek bulunabilir.
if (isProduction && config.adminKey && config.adminKey.length < 24) throw new Error('ADMIN_KEY en az 24 karakter olmalı.');
// Onaylayacak sayfa kapalıyken yeni gelen hiç kimse görünmezdi.
if (config.photoReview === 'before' && !config.adminKey) throw new Error('Fotoğraf onayı için ADMIN_KEY gerekli. Onaysız göstermek için PHOTO_REVIEW=after ver.');
