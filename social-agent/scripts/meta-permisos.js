// Qué puede hacer cada token de Meta con el PÚBLICO: un permiso sirve si el token lo trae Y su app lo tiene aprobado ("live").
// Lo usan amg-token-dm.js e instagram-amg.js. Nunca imprime tokens ni claves.
import { config } from '../src/config.js';
import { graphCall } from '../src/publishers/meta.js';

export const COMENTARIOS = { instagram: ['instagram_manage_comments'], facebook: ['pages_manage_engagement', 'pages_read_user_content', 'pages_read_engagement'] };
export const corto = (e) => String(e?.message || e).replace(/access_token=[^&\s]+/g, 'access_token=…').replace(/EAA\w+/g, '…').slice(0, 170);
const apps = new Map(), tokens = new Map();
const una = (m, k, f) => { if (!m.has(k)) m.set(k, f()); return m.get(k); };
/** { clave, aprobados: Set|null, webhooks: { page, instagram } } de una app (null = no se pudo saber). */
export const app = (id) => una(apps, String(id), async () => {
  for (const s of [config.whatsappApp.secret, ...config.metaWebhook.otrosSecretos].filter(Boolean)) {
    try {
      const t = `${id}|${s}`, r = await graphCall('GET', `${id}/permissions`, {}, t);
      const w = await graphCall('GET', `${id}/subscriptions`, {}, t).catch(() => null);
      const recibe = (o) => { const x = (w?.data || []).find((y) => y.object === o); return w ? !!x && x.active !== false && (x.fields || []).some((f) => (f.name || f) === 'messages') : null; };
      return { token: t, subs: w?.data || null, aprobados: new Set((r.data || []).filter((x) => x.status === 'live').map((x) => x.permission)), webhooks: { page: recibe('page'), instagram: recibe('instagram') } };
    } catch { /* clave de otra app */ }
  }
  return { aprobados: null, webhooks: { page: null, instagram: null } };
});
/** Datos de un token: { token, ok, error, app, id, vence, scopes, publico(p) → true|false|null } */
export const info = (token) => una(tokens, token, async () => {
  try {
    const d = (await graphCall('GET', 'debug_token', { input_token: token }, token)).data || {}, a = await app(d.app_id), scopes = d.scopes || [];
    return { token, ok: d.is_valid !== false, app: d.application || d.app_id, id: String(d.app_id), vence: d.expires_at || 0, scopes, webhooks: a.webhooks,
      publico: (p) => (!scopes.includes(p) ? false : a.aprobados ? a.aprobados.has(p) : null) };
  } catch (e) { return { token, ok: false, error: corto(e), scopes: [], webhooks: {}, publico: () => false }; }
});
