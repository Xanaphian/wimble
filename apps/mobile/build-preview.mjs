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
const app = `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><title>Wimble</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${style}
<style>
/* iPhone görünümünde çentik ve alt çizgi payı; safe-area-context bu öğenin iç boşluğunu okur. */
[data-phone] div[style*="safe-area-inset-top"] { padding-top: 62px !important; padding-bottom: 34px !important; }
[data-phone] * { scrollbar-width: none; }
</style>
<script>
// Önizleme gömülü bir sayfada açılır; adres satırı değişmeden gezinilir.
for (const name of ['pushState', 'replaceState']) {
  const original = history[name].bind(history);
  history[name] = (state) => { try { original(state, ''); } catch {} };
}
const root = document.documentElement;
addEventListener('message', (e) => { if (e.source === parent && e.data) root.toggleAttribute('data-phone', !!e.data.phone); });
new MutationObserver(() => parent.postMessage({ bar: root.dataset.bar, scheme: root.dataset.scheme, glass: root.dataset.glass }, '*')).observe(root, { attributeFilter: ['data-bar', 'data-scheme', 'data-glass'] });
</script></head><body><div id="root"></div>
${scripts.map((f) => `<script>${inline(readFileSync(f, 'utf8'))}</script>`).join('\n')}
</body></html>`;
// Uygulama kendi çerçevesinde çalışır; ölçüleri telefonunki olur, tuşa basınca baştan başlamaz.
const shell = readFileSync(new URL('./preview-shell.html', import.meta.url), 'utf8');
writeFileSync(out, shell.replace("/*APP*/''", () => JSON.stringify(app).replace(/</g, '\\u003c')));
console.log(`${out} hazır`);
