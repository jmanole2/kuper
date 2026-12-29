// Pone un token nuevo de mensajes directos (Messenger + Instagram) en las marcas de AMG que lo necesitan. Lo usa deploy/amg-token.py:
// lee el token por la entrada, explica por stderr y devuelve por stdout (JSON, con tokens de página) lo que va al .env de cada agente,
// así que NO se corre a mano. Una marca solo cambia si el token nuevo ya probó que puede leer su Instagram; las que ya están bien no se tocan.
import { readFileSync } from 'node:fs';
import * as db from '../src/db.js';
import { config } from '../src/config.js';
import { graphCall } from '../src/publishers/meta.js';

const di = (t) => console.error(t);
const corto = (e) => String(e?.message || e).replace(/access_token=[^&\s]+/g, 'access_token=…').replace(/EAA\w+/g, '…').slice(0, 170);
const norm = (s) => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const alto = (t) => { di(`✖ ${t}`); process.exit(1); };
const token = readFileSync(0, 'utf8').replace(/["'\s]/g, '');
if (!/^EAA\w{30,}$/.test(token)) alto('Eso no parece un token de Meta. No cambié nada.');
db.openDb();
const debug = async (t) => (await graphCall('GET', 'debug_token', { input_token: t }, t)).data || {};
const leeIg = (page, t) => graphCall('GET', `${page}/conversations`, { platform: 'instagram', limit: '1', fields: 'updated_time' }, t);

const d = await debug(token).catch((e) => alto(`El token no sirve: ${corto(e)}. No cambié nada.`));
const faltan = ['pages_show_list', 'pages_manage_metadata', 'pages_messaging', 'instagram_basic', 'instagram_manage_messages', 'business_management'].filter((p) => !(d.scopes || []).includes(p));
di(`App del token: ${d.application || d.app_id}`);
if (faltan.length) alto(`Al token le faltan permisos: ${faltan.join(', ')}. Genera otro con esos marcados. No cambié nada.`);
if (d.expires_at) alto(`Ese token vence el ${new Date(d.expires_at * 1000).toISOString().slice(0, 10)}. Genera otro que no venza (Nunca). No cambié nada.`);

// ¿La app ya tiene aprobado Messenger para cualquier persona? Si no se puede confirmar, no se mueve a una marca que hoy contesta Messenger con otra app.
let messenger = null;
for (const s of [config.whatsappApp.secret, ...config.metaWebhook.otrosSecretos].filter(Boolean)) {
  try { const r = await graphCall('GET', `${d.app_id}/permissions`, {}, `${d.app_id}|${s}`); messenger = (r.data || []).some((x) => x.permission === 'pages_messaging' && x.status === 'live'); break; } catch { /* clave de otra app */ }
}
let paginas = [];
try {
  let r = await graphCall('GET', 'me/accounts', { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '100' }, token);
  paginas = r.data || [];
  while (r.paging?.next && paginas.length < 500) { r = await (await fetch(r.paging.next)).json(); paginas.push(...(r.data || [])); }
} catch (e) { alto(`No pude leer las páginas: ${corto(e)}. No cambié nada.`); }
di(`El token ve ${paginas.length} página(s).\n`);

const { marcas } = JSON.parse(readFileSync(new URL('./datos/amg.json', import.meta.url), 'utf8'));
async function marca(m) {
  const c = db.listClients().find((x) => x.slug === m.slug), n = m.nombre;
  if (!c) return di(`✖ ${n}: no existe en el panel`);
  const cr = db.clientCredentials(c), meta = cr.meta || {}, viejo = meta.page_token_dm || meta.page_token;
  const dv = viejo ? await debug(viejo).catch(() => null) : null;
  const sano = dv && dv.is_valid !== false && !dv.expires_at && String(dv.app_id) === String(d.app_id) && meta.ig_user_id && await leeIg(meta.page_id, viejo).then(() => true, () => false);
  if (sano) return di(`✔ ${n}: ya estaba bien, no la toqué`);
  const b = [n, ...(m.paginas || [])].map(norm);
  const p = paginas.find((x) => String(x.id) === String(meta.page_id)) || paginas.find((x) => b.includes(norm(x.name)));
  if (!p) return di(`✖ ${n}: su página de Facebook no está asignada al usuario del sistema`);
  if (!p.instagram_business_account) return di(`✖ ${n}: la página "${p.name}" no tiene Instagram ligado (o falta asignarlo)`);
  if (dv && dv.is_valid !== false && String(dv.app_id) !== String(d.app_id) && messenger !== true) return di(`✖ ${n}: no la cambié. Hoy contesta Messenger con la app "${dv.application}" y ${messenger === false ? `"${d.application}" todavía no tiene aprobado Messenger (pages_messaging)` : 'no pude confirmar que la otra app tenga aprobado Messenger'}`);
  try { await leeIg(p.id, p.access_token); } catch (e) { return di(`✖ ${n}: con el token nuevo Instagram tampoco deja leer: ${corto(e)}`); }
  try { await graphCall('POST', `${p.id}/subscribed_apps`, { subscribed_fields: 'messages,messaging_postbacks,messaging_referrals' }, p.access_token); }
  catch (e) { return di(`✖ ${n}: no pude suscribir la página: ${corto(e)}`); }
  db.updateClient(c.id, { credentials: { ...cr, meta: { ...meta, page_id: p.id, ig_user_id: p.instagram_business_account.id, page_token_dm: p.access_token } },
    ...(cr.agente_url ? { config: { ...c.config, mensajes_directos: { ...(c.config.mensajes_directos || {}), reenviar: true } } } : {}) });
  db.logEvent({ clientId: c.id, tipo: 'meta_conectado', detalle: `mensajes directos: ${p.name} + @${p.instagram_business_account.username}` });
  di(`✔ ${n}: conectada con "${p.name}" y @${p.instagram_business_account.username}`);
  const puerto = Number((cr.agente_url || '').match(/^http:\/\/127\.0\.0\.1:(\d+)/)?.[1]) || 0;
  if (!puerto) return di(`  ⚠ ${n} todavía no tiene su agente instalado en este servidor`);
  return { nombre: n, puerto, token: p.access_token };
}
const out = [];
for (const m of marcas) { const r = await marca(m).catch((e) => di(`✖ ${m.nombre}: ${corto(e)}`)); if (r) out.push(r); }
process.stdout.write(`${JSON.stringify(out)}\n`);
process.exit(0);
