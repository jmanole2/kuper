// ¿Por qué no contesta Messenger en una marca de AMG? Sigue el camino del mensaje paso a paso. No imprime tokens ni el texto de los chats.
//   node --env-file=.env scripts/amg-messenger.js [--arreglar]
// --arreglar: solo si a la app le FALTA avisar los mensajes de páginas (Webhooks → Page → messages), lo activa hacia este panel.
// Si ya avisa a otra dirección no la cambia, solo lo dice.
import { readFileSync } from 'node:fs';
import * as db from '../src/db.js';
import { config } from '../src/config.js';
import { graphCall } from '../src/publishers/meta.js';
import { app, corto, info } from './meta-permisos.js';

const arreglar = process.argv.includes('--arreglar');
const URL_PANEL = `${config.publicBaseUrl.replace(/\/+$/, '')}/webhooks/meta`, CAMPOS = ['messages', 'messaging_postbacks', 'messaging_referrals'];
const hora = (t) => new Date(t).toLocaleString('es-MX', { timeZone: config.timezone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
db.openDb();
const { marcas } = JSON.parse(readFileSync(new URL('./datos/amg.json', import.meta.url), 'utf8'));
const vistas = new Set();
for (const m of marcas) {
  const c = db.listClients().find((x) => x.slug === m.slug), meta = (c && db.clientCredentials(c).meta) || {}, token = meta.page_token_dm || meta.page_token;
  console.log(m.nombre);
  if (!meta.page_id || !token) { console.log('   ✖ sin página conectada'); continue; }
  const d = await info(token);
  if (!d.ok) { console.log(`   ✖ token vencido o inválido`); continue; }
  const a = await app(d.id);
  if (!vistas.has(d.id)) {
    vistas.add(d.id);
    const p = (a.subs || []).find((x) => x.object === 'page'), campos = (p?.fields || []).map((f) => f.name || f), bien = p && p.active !== false && campos.includes('messages');
    if (!a.subs) console.log(`   ? "${d.app}": no pude ver sus Webhooks`);
    else if (bien) console.log(`   ${p.callback_url === URL_PANEL ? '✔' : '✖'} "${d.app}" avisa los mensajes de Messenger a ${p.callback_url}`);
    else {
      console.log(`   ✖ "${d.app}" NO avisa los mensajes de Messenger (Webhooks → Page)`);
      if (arreglar && (!p || p.callback_url === URL_PANEL)) {
        try { await graphCall('POST', `${d.id}/subscriptions`, { object: 'page', callback_url: URL_PANEL, verify_token: config.metaWebhook.verifyToken, fields: [...new Set([...campos, ...CAMPOS])].join(',') }, a.token); console.log('   ✔ ARREGLADO: ya los avisa a este panel'); }
        catch (e) { console.log(`   ✖ no pude activarlo: ${corto(e)}`); }
      } else if (p) console.log(`     (hoy avisa otras cosas a ${p.callback_url}; no lo cambié)`);
    }
  } else console.log(`   · usa la misma app "${d.app}"`);
  try {
    const s = (await graphCall('GET', `${meta.page_id}/subscribed_apps`, {}, token)).data || [];
    console.log(`   Apps conectadas a la página: ${s.map((x) => `${x.name || x.id}${(x.subscribed_fields || []).includes('messages') ? ' (mensajes)' : ''}`).join(', ') || 'ninguna'}`);
  } catch (e) { console.log(`   ? apps de la página: ${corto(e)}`); }
  try {
    const r = await graphCall('GET', `${meta.page_id}/conversations`, { platform: 'messenger', limit: '3', fields: 'updated_time,messages.limit(3){created_time,from{id}}' }, token);
    for (const v of r.data || []) console.log(`   Chat: ${(v.messages?.data || []).reverse().map((x) => `${String(x.from?.id) === String(meta.page_id) ? 'MARCA' : 'cliente'} ${hora(x.created_time)}`).join(' → ')}`);
    if (!r.data?.length) console.log('   Sin chats de Messenger');
  } catch (e) { console.log(`   ? chats: ${corto(e)}`); }
}
process.exit(0);
