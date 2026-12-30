// "Required API test calls" de la revisión de Meta: usa una vez cada permiso con la app de Kuper, para que Meta lo registre.
// Casi todo es lectura. Lo que escribe es solo en la página propia (por defecto "Kuper Media") y no se ve en público: un borrador sin
// publicar con un comentario (se borra al final) y una foto de Instagram preparada pero NO publicada (caduca sola).
// El token se pide oculto, no se guarda ni se imprime:
//   read -rsp "Token: " T; echo; printf %s "$T" | sudo -u agente … node --env-file=.env scripts/meta-pruebas.js; unset T
//   Opcional: --pagina "Nombre exacto de la página propia"
import { readFileSync } from 'node:fs';
import { config } from '../src/config.js';
import { graphCall } from '../src/publishers/meta.js';
import { corto } from './meta-permisos.js';

const i = process.argv.indexOf('--pagina'), MIA = i > 0 ? process.argv[i + 1] : 'Kuper Media';
const norm = (s) => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const fin = (t, c = 0) => { console.log(t); process.exit(c); };
const token = readFileSync(0, 'utf8').replace(/["'\s]/g, '');
if (!/^EAA\w{20,}/.test(token)) fin('✖ Eso no parece un token de Meta. No hice nada.', 1);
let d;
try { d = (await graphCall('GET', 'debug_token', { input_token: token }, token)).data; } catch (e) { fin(`✖ Meta no aceptó el token: ${corto(e)}`, 1); }
if (config.whatsappApp.id && String(d.app_id) !== String(config.whatsappApp.id)) fin(`✖ Ese token es de la app "${d.application}", no de la de Kuper. Genera otro eligiendo Kuper Media Agente Whats. No hice nada.`, 1);
const scopes = new Set(d.scopes || []), res = {};
const prueba = async (permiso, f) => {
  if (!scopes.has(permiso)) { res[permiso] = 'el token no lo trae: márcalo al generarlo'; return null; }
  try { const r = await f(); res[permiso] = true; return r; } catch (e) { res[permiso] = corto(e); return null; }
};
const primero = (r, que) => { const x = r?.data?.[0]; if (!x) throw new Error(`no encontré ${que}`); return x; };

await prueba('business_management', () => graphCall('GET', 'me/businesses', { limit: '1' }, token));
const paginas = (await prueba('pages_show_list', () => graphCall('GET', 'me/accounts', { fields: 'id,name,access_token,instagram_business_account{id}', limit: '100' }, token)))?.data || [];
const mia = paginas.find((p) => norm(p.name) === norm(MIA));
if (!paginas.length) console.log('⚠ El token no ve ninguna página.');
const lee = mia || paginas[0], tk = lee?.access_token;
const conIg = [mia, ...paginas].find((p) => p?.instagram_business_account), ig = conIg?.instagram_business_account?.id, tkIg = conIg?.access_token;
const falta = (que) => { throw new Error(que); };

await prueba('pages_manage_metadata', () => (lee ? graphCall('GET', `${lee.id}/subscribed_apps`, {}, tk) : falta('sin página')));
await prueba('pages_messaging', () => (lee ? graphCall('GET', `${lee.id}/conversations`, { platform: 'messenger', limit: '1' }, tk) : falta('sin página')));
const post = await prueba('pages_read_engagement', async () => (lee ? primero(await graphCall('GET', `${lee.id}/posts`, { fields: 'id', limit: '1' }, tk), 'publicaciones en la página') : falta('sin página')));
await prueba('pages_read_user_content', () => (post ? graphCall('GET', `${post.id}/comments`, { fields: 'id', limit: '1' }, tk) : falta('no hay una publicación para leer sus comentarios')));
await prueba('instagram_basic', () => (ig ? graphCall('GET', ig, { fields: 'username' }, tkIg) : falta('ninguna página tiene Instagram ligado')));
await prueba('instagram_manage_comments', async () => { if (!ig) falta('sin Instagram'); const m = primero(await graphCall('GET', `${ig}/media`, { fields: 'id', limit: '1' }, tkIg), 'publicaciones de Instagram'); return graphCall('GET', `${m.id}/comments`, { fields: 'id', limit: '1' }, tkIg); });
await prueba('instagram_manage_insights', () => (ig ? graphCall('GET', `${ig}/insights`, { metric: 'reach', period: 'day' }, tkIg) : falta('sin Instagram')));
const cuenta = await prueba('ads_read', async () => primero(await graphCall('GET', 'me/adaccounts', { fields: 'id', limit: '1' }, token), 'cuentas publicitarias asignadas'));
if (cuenta) await prueba('ads_read', () => graphCall('GET', `${cuenta.id}/insights`, { date_preset: 'last_30d', fields: 'spend', limit: '1' }, token));
await prueba('ads_management', () => (cuenta ? graphCall('GET', `${cuenta.id}/customaudiences`, { fields: 'id', limit: '1' }, token) : falta('sin cuenta publicitaria')));

// Escritura: solo en la página propia y sin que se vea en público.
const sinMia = `no encontré la página "${MIA}" en el token`;
const borrador = await prueba('pages_manage_posts', () => (mia ? graphCall('POST', `${mia.id}/feed`, { message: 'Borrador de prueba (no publicado)', published: 'false' }, mia.access_token) : falta(sinMia)));
await prueba('pages_manage_engagement', () => (borrador ? graphCall('POST', `${borrador.id}/comments`, { message: 'Prueba' }, mia.access_token) : falta('no se pudo crear el borrador')));
if (borrador) {
  try { await graphCall('DELETE', borrador.id, {}, mia.access_token); } catch { console.log(`⚠ No pude borrar el borrador (no está publicado). Bórralo en Meta Business Suite de ${MIA}.`); }
}
await prueba('instagram_content_publish', async () => {
  if (!mia?.instagram_business_account) falta(mia ? `"${MIA}" no tiene Instagram ligado` : sinMia);
  const foto = (await graphCall('GET', `${mia.id}/picture`, { redirect: 'false', width: '720', height: '720' }, mia.access_token)).data?.url;
  return graphCall('POST', `${mia.instagram_business_account.id}/media`, { image_url: foto, caption: 'Prueba' }, mia.access_token); // se prepara, no se publica
});

const mal = Object.entries(res).filter(([, v]) => v !== true);
for (const [p, v] of Object.entries(res)) console.log(v === true ? `✔ ${p}` : `✖ ${p}: ${v}`);
fin(mal.length ? `\nListas ${Object.keys(res).length - mal.length} de ${Object.keys(res).length}. Mándame este resultado.` : '\n✔ Todas hechas. Meta puede tardar hasta 2 días en marcarlas.');
