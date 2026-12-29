// ¿Ya funcionan los mensajes directos de Instagram en las marcas de AMG? Revisa cada paso y dice cuál falta. Nunca imprime tokens ni claves.
//   node --env-file=.env scripts/instagram-amg.js             (solo revisa, no cambia nada)
//   node --env-file=.env scripts/instagram-amg.js --activar   (además suscribe las páginas que falten a los mensajes de la app)
import { readFileSync } from 'node:fs';
import * as db from '../src/db.js';
import { config } from '../src/config.js';
import { graphCall } from '../src/publishers/meta.js';

const activar = process.argv.includes('--activar');
const corto = (e) => String(e?.message || e).replace(/access_token=[^&\s]+/g, 'access_token=…').replace(/EAA\w+/g, '…').slice(0, 200);
const CAMPOS = ['messages', 'messaging_postbacks', 'messaging_referrals'];
const PERMISOS = ['instagram_manage_messages', 'instagram_basic', 'pages_messaging'];
db.openDb();
const secretos = [config.whatsappApp.secret, ...config.metaWebhook.otrosSecretos].filter(Boolean);
const apps = new Map();
/** Suscripción de la app a los mensajes de Instagram (se prueba con las claves que ya están en el .env). */
async function revisarApp(id) {
  if (!apps.has(id)) apps.set(id, (async () => {
    for (const s of secretos) {
      try {
        const r = await graphCall('GET', `${id}/subscriptions`, {}, `${id}|${s}`), ig = (r.data || []).find((x) => x.object === 'instagram');
        const campos = (ig?.fields || []).map((f) => f.name || f);
        return { ok: !!ig && ig.active !== false && campos.includes('messages'), url: ig?.callback_url || '', campos };
      } catch { /* esa clave es de otra app */ }
    }
    return { ok: null };
  })());
  return apps.get(id);
}
async function revisar({ slug, nombre }) {
  const c = db.listClients().find((x) => x.slug === slug), L = [], falta = [];
  const pon = (ok, t) => { L.push(`   ${ok === null ? '?' : ok ? '✔' : '✖'} ${t}`); if (ok === false) falta.push(t); };
  if (!c) return { nombre, L: ['   ✖ no existe en el panel'], falta: ['no existe'] };
  const cr = db.clientCredentials(c), m = cr.meta || {}, token = m.page_token_dm || m.page_token;
  if (!token || !m.page_id) return { nombre, L: ['   ✖ sin página de Facebook conectada'], falta: ['sin página'] };
  pon(!!m.ig_user_id, m.ig_user_id ? 'Instagram ligado a su página' : 'su Instagram no está ligado a la página de Facebook');
  let app = null;
  try {
    const d = (await graphCall('GET', 'debug_token', { input_token: token }, token)).data || {};
    app = d.app_id; const no = PERMISOS.filter((p) => !(d.scopes || []).includes(p));
    if (d.expires_at) pon(false, `su token vence el ${new Date(d.expires_at * 1000).toISOString().slice(0, 10)}`);
    pon(d.is_valid !== false && !no.length, no.length ? `al token de la app "${d.application || app}" le falta: ${no.join(', ')}` : `permisos completos (app "${d.application || app}")`);
  } catch (e) { pon(null, `no pude leer los permisos del token: ${corto(e)}`); }
  if (app) {
    const a = await revisarApp(app);
    pon(a.ok, a.ok ? `la app recibe los mensajes de Instagram en ${a.url}` : a.ok === null ? 'no pude revisar la suscripción de la app (su clave no está en el .env)' : 'la app no está suscrita a los mensajes de Instagram (Webhooks → Instagram → messages)');
  }
  const suscritos = async () => ((await graphCall('GET', `${m.page_id}/subscribed_apps`, {}, token)).data || []).find((x) => String(x.id) === String(app))?.subscribed_fields || [];
  try {
    let f = await suscritos();
    if (!f.includes('messages') && activar) { await graphCall('POST', `${m.page_id}/subscribed_apps`, { subscribed_fields: [...new Set([...f, ...CAMPOS])].join(',') }, token); f = await suscritos(); }
    pon(f.includes('messages'), f.includes('messages') ? 'la página manda sus mensajes a la app' : 'la página no manda sus mensajes a la app (se arregla con --activar)');
  } catch (e) { pon(null, `no pude ver la suscripción de la página: ${corto(e)}`); }
  if (m.ig_user_id) try {
    const r = await graphCall('GET', `${m.page_id}/conversations`, { platform: 'instagram', limit: '1', fields: 'updated_time' }, token);
    pon(true, `puede leer sus mensajes de Instagram${r.data?.[0] ? ` (último: ${String(r.data[0].updated_time).slice(0, 10)})` : ' (todavía no hay ninguno)'}`);
  } catch (e) { pon(false, `Instagram no deja leer los mensajes: ${corto(e)}`); }
  pon(c.config?.mensajes_directos?.reenviar === true && !!cr.agente_url, c.config?.mensajes_directos?.reenviar === true && cr.agente_url ? 'el panel le pasa los mensajes a su agente' : 'el panel no le está pasando los mensajes a su agente');
  if (cr.agente_url) try {
    const h = await (await fetch(`${cr.agente_url.replace(/\/+$/, '')}/health`, { signal: AbortSignal.timeout(6000) })).json();
    pon(!h.pausado, h.pausado ? 'su agente está EN PAUSA' : 'su agente está encendido');
  } catch { pon(false, 'su agente no contesta'); }
  return { nombre, L, falta };
}
const { marcas } = JSON.parse(readFileSync(new URL('./datos/amg.json', import.meta.url), 'utf8'));
const res = await Promise.all(marcas.map((x) => revisar(x).catch((e) => ({ nombre: x.nombre, L: [`   ? ${corto(e)}`], falta: ['error'] }))));
for (const r of res) console.log(`${r.falta.length ? '✖' : '✔'} ${r.nombre}\n${r.L.join('\n')}`);
console.log(`\nListas para Instagram: ${res.filter((r) => !r.falta.length).length} de ${res.length}`);
process.exit(0);
