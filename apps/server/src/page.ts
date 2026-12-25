/** Uygulaması olmayanların da açabildiği küçük sayfalar. `body` güvenilir HTML olmalı, kullanıcı yazısı konmaz. */
export const page = (title: string, body: string) => `<!doctype html>
<html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer">
<title>${title} - Wimble</title>
<style>
:root{color-scheme:light dark}
body{font:17px/1.5 system-ui,sans-serif;max-width:520px;margin:12vh auto;padding:0 22px;color:light-dark(#171a21,#f1f3f7);background:light-dark(#fff,#12151c)}
h1{font-size:30px;line-height:1.15;letter-spacing:-.02em;margin:0 0 12px}
button{font:inherit;font-weight:700;border:0;border-radius:14px;padding:14px 20px;color:light-dark(#fff,#12151c);background:light-dark(#171a21,#f1f3f7);cursor:pointer}
</style><h1>${title}</h1>${body}</html>`;
