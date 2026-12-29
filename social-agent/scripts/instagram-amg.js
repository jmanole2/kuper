// Revisión de AMG, marca por marca: ¿Messenger, Instagram y comentarios le contestan al PÚBLICO? No cambia nada ni imprime tokens.
//   node --env-file=.env scripts/instagram-amg.js
import { readFileSync } from 'node:fs';
import * as db from '../src/db.js';
import { graphCall } from '../src/publishers/meta.js';
import * as com from '../src/engage/comentarios.js';
import { COMENTARIOS, corto, info } from './meta-permisos.js';

db.openDb();
const { marcas } = JSON.parse(readFileSync(new URL('./datos/amg.json', import.meta.url), 'utf8'));
async function dm(m, token, permiso, plataforma, objeto) {
  if (!token) return [false, 'sin token'];
  const d = await info(token);
  if (!d.ok) return [false, `token vencido o inválido: ${d.error || ''}`];
  const p = d.publico(permiso);
  if (p !== true) return [p, p === null ? `no pude confirmar si "${d.app}" tiene aprobado ${permiso}` : `"${d.app}" no tiene ${permiso} aprobado para el público`];
  if (d.webhooks[objeto] === false) return [false, `"${d.app}" no está suscrita a esos mensajes (Webhooks)`];
  try {
    const s = ((await graphCall('GET', `${m.page_id}/subscribed_apps`, {}, token)).data || []).find((x) => String(x.id) === d.id)?.subscribed_fields || [];
    if (!s.includes('messages')) return [false, `la página no le manda sus mensajes a "${d.app}"`];
    const r = await graphCall('GET', `${m.page_id}/conversations`, { platform: plataforma, limit: '1', fields: 'updated_time' }, token);
    return [true, `"${d.app}"${r.data?.[0] ? `, último mensaje ${String(r.data[0].updated_time).slice(0, 10)}` : ''}${d.vence ? ` · OJO: vence el ${new Date(d.vence * 1000).toISOString().slice(0, 10)}` : ''}`];
  } catch (e) { return [false, corto(e)]; }
}
async function comentarios(c, m) {
  const aj = com.ajustes(c), r = com.resumen(c.id), d = m.page_token ? await info(m.page_token) : null, out = [];
  if (!d?.ok) return [[false, `Comentarios: ${d ? `token vencido o inválido: ${d.error || ''}` : 'sin token'}`]];
  for (const red of ['instagram', 'facebook']) {
    const ps = COMENTARIOS[red], falta = ps.filter((p) => d.publico(p) !== true);
    let lee = 'lee sus publicaciones';
    try { await graphCall('GET', red === 'instagram' ? `${m.ig_user_id}/media` : `${m.page_id}/published_posts`, { fields: `id,${red === 'instagram' ? 'comments' : 'comments.limit(1)'}{id}`, limit: '1' }, m.page_token); } catch (e) { lee = `no lee: ${corto(e)}`; }
    out.push([falta.length ? false : lee.startsWith('lee'), `Comentarios ${red}: ${falta.length ? `"${d.app}" sin aprobar: ${falta.join(', ')}` : `aprobados en "${d.app}"`} · ${lee}`]);
  }
  out.push([aj.activo && !aj.pausado && !aj.revision, `Comentarios en el panel: ${!aj.activo ? 'APAGADO' : aj.pausado ? 'EN PAUSA' : aj.revision ? 'en revisión (nada sale hasta que lo apruebes)' : 'contesta solo'} · 30 días: ${r.total} vistos, ${r.contestados} contestados, ${r.por_aprobar} por aprobar`]);
  return out;
}
const res = await Promise.all(marcas.map(async ({ slug, nombre }) => {
  try {
    const c = db.listClients().find((x) => x.slug === slug), cr = c ? db.clientCredentials(c) : {}, m = cr.meta || {};
    if (!m.page_id) return { nombre, L: [[false, 'sin página de Facebook conectada']] };
    const fb = m.page_token_dm || m.page_token;
    const [a, b, k] = await Promise.all([dm(m, fb, 'pages_messaging', 'messenger', 'page'), m.ig_user_id ? dm(m, m.page_token_ig || fb, 'instagram_manage_messages', 'instagram', 'instagram') : [false, 'Instagram no está ligado a la página'], comentarios(c, m)]);
    let ag = [false, 'su agente no contesta'];
    try { const h = await (await fetch(`${String(cr.agente_url).replace(/\/+$/, '')}/health`, { signal: AbortSignal.timeout(6000) })).json(); ag = [!h.pausado, h.pausado ? 'su agente está EN PAUSA' : 'su agente está encendido']; } catch { /* apagado */ }
    if (c.config?.mensajes_directos?.reenviar !== true) ag = [false, 'el panel no le pasa los mensajes a su agente'];
    return { nombre, L: [[a[0], `Messenger: ${a[1]}`], [b[0], `Instagram: ${b[1]}`], ag, ...k] };
  } catch (e) { return { nombre, L: [[null, corto(e)]] }; }
}));
for (const r of res) console.log(`${r.nombre}\n${r.L.map(([ok, t]) => `   ${ok === true ? '✔' : ok === null ? '?' : '✖'} ${t}`).join('\n')}`);
process.exit(0);
