// Conecta Competencia (y el token de Anuncios) de una marca con un token de la app de Kuper, sin tocar el token con el que publica.
// Primero dice qué le falta al token actual; luego prueba el nuevo leyendo una cuenta de la competencia y solo lo guarda si funciona.
// El token se pide oculto y nunca se imprime:
//   read -rsp "Token: " T; echo; printf %s "$T" | sudo -u agente … node --env-file=.env scripts/token-competencia.js; unset T
import { readFileSync } from 'node:fs';
import * as db from '../src/db.js';
import { graphCall } from '../src/publishers/meta.js';
import { fetchCompetitor } from '../src/competitors/instagram.js';
import { corto, info } from './meta-permisos.js';

const fin = (t, c = 0) => { console.log(t); process.exit(c); };
const slug = process.argv.find((a) => a.startsWith('--slug='))?.slice(7) || 'kuper-media';
const c = db.listClients().find((x) => x.slug === slug);
if (!c) fin(`✖ No existe la marca ${slug}`, 1);
const token = readFileSync(0, 'utf8').replace(/["'\s]/g, '');
if (!/^EAA\w{20,}/.test(token)) fin('✖ Eso no parece un token de Meta. No cambié nada.', 1);
const creds = db.clientCredentials(c), meta = creds.meta || {};
const rival = db.listCompetitors(c.id).find((x) => x.plataforma === 'instagram')?.handle;
if (!rival) fin('✖ La marca no tiene cuentas de Instagram en Competencia.', 1);
// Meta pide los tres primeros, y uno de anuncios cuando la página se maneja desde el portafolio.
const faltan = (s) => [...['instagram_basic', 'instagram_manage_insights', 'pages_read_engagement'].filter((p) => !s.includes(p)), ...(s.includes('ads_read') || s.includes('ads_management') ? [] : ['ads_read'])];
const decir = (n, i) => console.log(i.ok ? `${n}: app "${i.app}" · ${faltan(i.scopes).length ? `le falta ${faltan(i.scopes).join(', ')}` : 'trae todos los permisos de Competencia'}` : `${n}: Meta no lo aceptó (${i.error || 'caducado'})`);

if (meta.page_token) decir('Token actual', await info(meta.page_token));
const n = await info(token);
decir('Token nuevo ', n);
if (!n.ok) fin('✖ No cambié nada.', 1);
if (faltan(n.scopes).length) fin('✖ Genera el token otra vez marcando esos permisos. No cambié nada.', 1);
let paginas;
try { paginas = (await graphCall('GET', 'me/accounts', { fields: 'id,name,access_token,instagram_business_account{id}', limit: '100' }, token)).data || []; } catch (e) { fin(`✖ No pude ver las páginas: ${corto(e)}. No cambié nada.`, 1); }
const mia = paginas.find((p) => (meta.page_id && p.id === String(meta.page_id)) || (meta.ig_user_id && p.instagram_business_account?.id === String(meta.ig_user_id)));
if (!mia?.access_token) fin(`✖ El token no ve la página de ${c.nombre}. Asígnala a Kuper Agente API (Asignar activos → Páginas, y también su Instagram) y genera el token otra vez. No cambié nada.`, 1);
if (!mia.instagram_business_account?.id) fin(`✖ El token ve la página, pero no su Instagram. Asigna la cuenta de Instagram a Kuper Agente API y repite. No cambié nada.`, 1);
const nueva = { ...meta, ig_user_id: meta.ig_user_id || mia.instagram_business_account.id, competencia_token: mia.access_token };
let r;
try { r = await fetchCompetitor(nueva, rival); } catch (e) {
  fin(`✖ Con todos los permisos, Meta contestó: ${corto(e)}\n${/\(code 10\)/.test(e.message) ? 'Falta que Meta apruebe instagram_manage_insights en la revisión de la app. ' : ''}No cambié nada.`, 1);
}
db.updateClient(c.id, { credentials: { ...creds, meta: { ...nueva, ...(n.scopes.includes('ads_read') ? { ads_token: token } : {}) } } });
fin(`✔ Leí @${r.cuenta}: ${r.seguidores} seguidores, ${r.posts_recientes.length} publicaciones.\n✔ Competencia y el token de Anuncios quedaron conectados en ${c.nombre}. El token de publicar no se tocó.`);
