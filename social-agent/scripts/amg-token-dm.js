// Mensajes directos de AMG con DOS apps de Meta: para cada marca elige, entre los tokens guardados y los que se peguen, el que de verdad
// puede contestarle al público en Messenger y el que puede en Instagram (pueden ser de apps distintas). Lo usa deploy/amg-token.py:
// tokens por la entrada (uno por línea, opcional), explica por stderr y devuelve por stdout el JSON para el .env de cada agente (con tokens),
// así que NO se corre a mano. Cada token se prueba antes de guardarse; el de comentarios (page_token) no se toca.
import { readFileSync } from 'node:fs';
import * as db from '../src/db.js';
import { graphCall } from '../src/publishers/meta.js';
import { corto, info } from './meta-permisos.js';

const di = (t) => console.error(t);
const norm = (s) => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const pegados = readFileSync(0, 'utf8').split('\n').map((x) => x.replace(/["'\s]/g, '')).filter(Boolean);
db.openDb();
const paginas = [];
for (const t of pegados) {
  const d = await info(t);
  if (!d.ok) { di(`✖ Un token pegado no sirve: ${d.error || 'no es válido'}`); continue; }
  if (d.vence) { di(`✖ El token pegado de "${d.app}" vence el ${new Date(d.vence * 1000).toISOString().slice(0, 10)}. Genera otro que no venza (Never). No lo usé.`); continue; }
  try {
    const lee = (fields) => graphCall('GET', 'me/accounts', { fields, limit: '100' }, t);
    // Una app solo de Messenger puede no tener permiso para ver el Instagram ligado: se leen las páginas sin ese dato.
    let r = await lee('id,name,access_token,instagram_business_account{id,username}').catch(() => lee('id,name,access_token')), n = 0;
    for (;;) { for (const p of r.data || []) { paginas.push(p); n++; } if (!r.paging?.next || n > 500) break; r = await (await fetch(r.paging.next)).json(); }
    di(`Token de "${d.app}": ve ${n} página(s).`);
  } catch (e) { di(`✖ No pude leer las páginas del token de "${d.app}": ${corto(e)}`); }
}
di('');
const { marcas } = JSON.parse(readFileSync(new URL('./datos/amg.json', import.meta.url), 'utf8'));
async function marca(m) {
  const c = db.listClients().find((x) => x.slug === m.slug), n = m.nombre;
  if (!c) return di(`✖ ${n}: no existe en el panel`);
  const cr = db.clientCredentials(c), meta = cr.meta || {}, b = [n, ...(m.paginas || [])].map(norm);
  const suyas = paginas.filter((x) => (meta.page_id ? String(x.id) === String(meta.page_id) : b.includes(norm(x.name))));
  const page = meta.page_id || suyas[0]?.id, ig = suyas.find((x) => x.instagram_business_account)?.instagram_business_account.id || meta.ig_user_id;
  if (!page) return di(`✖ ${n}: sin página de Facebook conectada`);
  const cands = [];
  for (const t of new Set([...suyas.map((x) => x.access_token), meta.page_token_dm, meta.page_token_ig, meta.page_token].filter(Boolean))) { const d = await info(t); if (d.ok && !d.vence) cands.push(d); }
  if (!cands.length) return di(`✖ ${n}: ningún token vigente (falta que nos den acceso a su página)`);
  // Messenger: la lista de permisos de Meta no siempre dice lo que pasa en la práctica. Si no lo marca aprobado, se prueba de verdad con
  // "escribiendo…" (no manda ningún mensaje) en el chat más reciente de esa página; si Meta lo acepta, ese token sirve.
  const pruebaMessenger = async (t) => {
    const r = await graphCall('GET', `${page}/conversations`, { platform: 'messenger', limit: '1', fields: 'updated_time,participants' }, t), v = r.data?.[0];
    const quien = (v?.participants?.data || []).find((x) => String(x.id) !== String(page))?.id;
    if (!quien || Date.now() - new Date(v.updated_time) > 23 * 3600000) throw new Error('no hay un chat de Messenger de hoy para probar: escríbele a la página desde otra cuenta y vuelve a correr esto');
    await graphCall('POST', `${page}/messages`, { recipient: JSON.stringify({ id: quien }), sender_action: 'typing_on' }, t);
  };
  // El token sirve si el permiso está aprobado para el público, lee las conversaciones y la página queda suscrita a su app.
  const elige = async (permiso, plataforma, objeto) => {
    let motivo = `ninguna app conectada tiene aprobado ${permiso}`;
    const fbk = plataforma === 'messenger', hoy = meta.page_token_dm || meta.page_token;
    // En Messenger primero va el que ya usa la marca: si contesta, no se cambia.
    for (const d of fbk ? [...cands].sort((x, y) => (y.token === hoy) - (x.token === hoy)) : cands) {
      const listado = d.publico(permiso) === true;
      if (!listado && !(fbk && d.scopes.includes(permiso))) continue;
      if (d.webhooks[objeto] === false) { motivo = `la app "${d.app}" no está suscrita a los mensajes de ${plataforma} (Webhooks)`; continue; }
      try {
        if (listado) await graphCall('GET', `${page}/conversations`, { platform: plataforma, limit: '1', fields: 'updated_time' }, d.token);
        else await pruebaMessenger(d.token);
        await graphCall('POST', `${page}/subscribed_apps`, { subscribed_fields: 'messages,messaging_postbacks,messaging_referrals' }, d.token);
        return { d, probado: !listado };
      } catch (e) { motivo = `${/^con /.test(motivo) ? `${motivo} · ` : ''}con "${d.app}": ${/pages_messaging|code 10\)/.test(e.message) ? 'Meta no deja contestarle al público' : corto(e)}`; }
    }
    return { motivo };
  };
  const fb = await elige('pages_messaging', 'messenger', 'page'), inst = ig ? await elige('instagram_manage_messages', 'instagram', 'instagram') : { motivo: 'no tiene Instagram ligado a su página' };
  di(`${fb.d && inst.d ? '✔' : fb.d || inst.d ? '⚠' : '✖'} ${n}\n   Messenger: ${fb.d ? `listo con "${fb.d.app}"${fb.probado ? ' (Meta aceptó la prueba en el chat más reciente)' : ''}` : fb.motivo}\n   Instagram: ${inst.d ? `listo con "${inst.d.app}"` : inst.motivo}`);
  if (!fb.d && !inst.d) return;
  const puerto = Number((cr.agente_url || '').match(/^http:\/\/127\.0\.0\.1:(\d+)/)?.[1]) || 0;
  if (!puerto) return di('   ⚠ todavía no tiene su agente instalado en este servidor; no guardé nada');
  // Sin uno de los dos, ese canal se queda con el token de siempre.
  const actual = meta.page_token_dm || meta.page_token, msg = fb.d?.token || actual, igt = inst.d?.token || meta.page_token_ig || actual;
  db.updateClient(c.id, { credentials: { ...cr, meta: { ...meta, page_id: page, ...(ig ? { ig_user_id: ig } : {}), page_token_dm: msg, page_token_ig: igt } },
    config: { ...c.config, mensajes_directos: { ...(c.config.mensajes_directos || {}), reenviar: true } } });
  return { nombre: n, puerto, token: msg, ig: igt };
}
const out = [];
// Fat Bastard sale en los videos de la revisión de Meta con la app de Kuper: no se mueve hasta que Meta conteste (después: --todas).
const ESPERAN = process.argv.includes('--todas') ? [] : ['amg-fatbastard'];
for (const m of marcas) { if (ESPERAN.includes(m.slug)) { di(`• ${m.nombre}: no la toqué; se queda con la app de Kuper hasta que Meta conteste la revisión`); continue; }
  const r = await marca(m).catch((e) => di(`✖ ${m.nombre}: ${corto(e)}`)); if (r) out.push(r); }
process.stdout.write(`\n@@${JSON.stringify(out)}\n`);
process.exit(0);
