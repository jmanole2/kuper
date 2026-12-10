import { config, hasAsset } from './config.js';
import { summary } from './loyalty.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

/** Página de la tarjeta del cliente con los botones para agregarla al Wallet. */
export function cardPage(c, { appleEnabled, googleEnabled }) {
  const s = summary(c);
  const q = `${c.serial}?t=${c.auth_token}`;
  const apple = appleEnabled
    ? `<a class="btn wallet apple" href="/apple/pass/${q}">Agregar a Apple Wallet</a>` : '';
  const google = googleEnabled
    ? `<a class="btn wallet google" href="/google/save/${q}">Agregar a Google Wallet</a>` : '';
  const none = !appleEnabled && !googleEnabled
    ? '<p class="error">Los Wallets todavía no están configurados. Pide ayuda en caja.</p>' : '';
  return `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tu tarjeta · ${esc(config.business.name)}</title>
<link rel="stylesheet" href="/styles.css">
<style>:root{--brand:${esc(config.colors.foreground)};--accent:${esc(config.colors.label)}}@media (prefers-color-scheme: light){:root{--bg:${esc(config.colors.background)}}}</style>
</head><body><main>
  ${hasAsset('logo.png') && config.showLogoOnPages
    ? `<img class="logo" src="/brand/logo.png" alt="${esc(config.business.name)}">`
    : `<div class="brand">${esc(config.business.name)}</div>`}
  <h1>¡Listo, ${esc(s.name.split(' ')[0])}!</h1>
  <p class="muted">Guarda tu tarjeta en el Wallet de tu celular. En cada visita muestra el código QR en caja para sumar un sello.</p>
  <div class="card">
    <img class="strip" src="/img/hero/${s.stamps}.png" alt="${s.stamps} de ${s.perCard} sellos">
    <p class="small muted" style="margin:12px 0 0">${s.stamps} de ${s.perCard} sellos · faltan ${s.next.remaining} para ${esc(s.next.name)}</p>
  </div>
  <div id="buttons">${apple}${google}${none}</div>
  <p class="small muted" style="margin-top:20px">Guarda esta página: si cambias de celular, desde aquí puedes volver a agregar tu tarjeta.</p>
</main>
<script>
  // Pone primero el botón del Wallet de este celular.
  const isAndroid = /android/i.test(navigator.userAgent);
  const b = document.getElementById('buttons'), g = b.querySelector('.google');
  if (isAndroid && g) b.prepend(g);
</script>
</body></html>`;
}
