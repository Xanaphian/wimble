import { buildApp } from './app.ts';
import type { SendCode } from './auth.ts';
import { config, isProduction } from './config.ts';
import { migrate } from './db.ts';
import { expoGateway } from './expo.ts';
import { startNotices } from './notices.ts';

const logCode: SendCode = async (phone, code, stopUrl) => console.log(`giriş kodu ${phone}: ${code} (istemiyorsa ${stopUrl})`);

if (isProduction) {
  // Gerçek SMS bağlanmadan yayına çıkılırsa herkes herkesin hesabına girebilir.
  throw new Error('SMS sağlayıcısı henüz bağlı değil. src/main.ts içindeki sendCode bağlanmadan yayına çıkılamaz.');
}

await migrate();
// Kodu ekranda göstermek ve bedava paket yalnızca geliştirme içindir; yukarıdaki engel kalkınca da yayında açılmaz.
const app = await buildApp({ sendCode: logCode, revealCode: !isProduction, testPurchases: !isProduction, logger: true });
startNotices(expoGateway(config.expoAccessToken), (error) => app.log.error(error));
await app.listen({ port: config.port, host: '0.0.0.0' });
