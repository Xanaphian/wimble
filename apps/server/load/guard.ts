import { config } from '../src/config.ts';

/** Bu betikler veritabanını ve fotoğraf klasörünü silip yeniden kurar; yalnızca bu iş için açılmış yerel olanlara dokunurlar. */
export function assertLoadDb(): void {
  const { hostname, pathname } = new URL(config.databaseUrl);
  if (!['localhost', '127.0.0.1'].includes(hostname) || !pathname.endsWith('_load')) {
    throw new Error('DATABASE_URL, yerelde ve adı _load ile biten bir veritabanı olmalı.');
  }
  if (!config.uploadDir.endsWith('-load')) throw new Error('UPLOAD_DIR, adı -load ile biten bir klasör olmalı.');
}
