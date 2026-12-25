// Sunucusuz önizlemeyi tek HTML dosyası olarak üretir: node build-preview.mjs <çıktı.html>
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = process.argv[2] ?? 'preview.html';
const dir = mkdtempSync(join(tmpdir(), 'wimble-'));
execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', dir], { stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_DEMO: '1' } });

const types = { ttf: 'font/ttf', jpg: 'image/jpeg' };
const inline = (code) => code
  .replace(/"(\/assets\/[^"]+\.(ttf|jpg))"/g, (_, path, ext) => `"data:${types[ext]};base64,${readFileSync(join(dir, path)).toString('base64')}"`)
  .replace(/<\/script/gi, '<\\/script');
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => join(dir, m[1]));
const style = html.match(/<style id="expo-reset">[\s\S]*?<\/style>/)?.[0] ?? '';
writeFileSync(out, `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><title>Wimble önizleme</title>
<meta name="claude:search" content="Sesli masalarda tanışılan bir flört uygulamasının tıklanabilir önizlemesi. Profiller kaydırılır, odalara oturulur, eşleşilir ve mesajlaşılır. Kişiler uydurma, sesler canlandırmadır.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${style}
<script>
// Önizleme gömülü bir sayfada açılır; adres satırı değişmeden gezinilir.
for (const name of ['pushState', 'replaceState']) {
  const original = history[name].bind(history);
  history[name] = (state) => { try { original(state, ''); } catch {} };
}
</script></head><body><div id="root"></div>
${scripts.map((f) => `<script>${inline(readFileSync(f, 'utf8'))}</script>`).join('\n')}
</body></html>`);
console.log(`${out} hazır`);
