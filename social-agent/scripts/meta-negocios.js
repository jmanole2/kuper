// A qué negocio de Meta (nombre e identificador) pertenecen la app de Kuper y el WhatsApp de cada marca. Solo lee; no imprime tokens.
//   sudo -u agente /opt/agente-social/node/bin/node --env-file=.env scripts/meta-negocios.js
import * as db from '../src/db.js';
import { config } from '../src/config.js';

db.openDb();
const app = config.whatsappApp || {};
const G = `https://graph.facebook.com/${app.graph || 'v23.0'}`;
const pedir = async (ruta, token) => {
  const r = await fetch(`${G}/${ruta}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(String(j.error?.message || `Meta respondió ${r.status}`).slice(0, 140));
  return j;
};
const ver = (b) => (b?.id ? `${b.name || 'sin nombre'} · ID ${b.id}` : 'Meta no lo dice');
if (app.id && app.secret) await pedir(`${app.id}?fields=name,owner_business`, `${app.id}|${app.secret}`).then((j) => console.log(`App "${j.name}": ${ver(j.owner_business)}`)).catch((e) => console.log(`App: ${e.message}`));
else console.log('App de Meta: sin datos en el servidor');
for (const c of db.listClients()) {
  let w = {}; try { w = db.clientCredentials(c).whatsapp || {}; } catch { /* sin acceso */ }
  if (!w.token) continue;
  if (w.waba_id) await pedir(`${w.waba_id}?fields=name,owner_business_info`, w.token).then((j) => console.log(`${c.nombre} (WhatsApp): ${ver(j.owner_business_info)}`)).catch((e) => console.log(`${c.nombre} (WhatsApp): ${e.message}`));
  await pedir('me/businesses?fields=id,name&limit=25', w.token).then((j) => (j.data || []).forEach((b) => console.log(`${c.nombre} (acceso a): ${ver(b)}`))).catch(() => {});
}
process.exit(0);
