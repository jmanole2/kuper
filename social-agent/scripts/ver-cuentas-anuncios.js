// Dice por qué el panel no puede leer las cuentas publicitarias de una marca: permisos del token, qué cuentas ve y cuáles se pueden leer.
// Solo lee; con --usar=<id> guarda esa cuenta en la marca, y solo si Meta deja leerla. No imprime tokens.
//   node scripts/ver-cuentas-anuncios.js [--slug=kuper-media] [--cuenta=<id>] [--usar=<id>]
import * as db from '../src/db.js';
import { ajustes } from '../src/anuncios.js';
import { graphCall } from '../src/publishers/meta.js';
import { info, corto } from './meta-permisos.js';

const op = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3).replace(/^act_/, '') || '';
const fin = (t, c = 0) => { console.log(t); process.exit(c); };
const slug = op('slug') || 'kuper-media', c = db.listClients().find((x) => x.slug === slug);
if (!c) fin(`✖ No existe la marca ${slug}`, 1);
const token = db.clientCredentials(c).meta?.ads_token, elegida = ajustes(c).cuenta.replace(/^act_/, '');
if (!token) fin('✖ La marca no tiene token de anuncios.', 1);
const i = await info(token);
console.log(i.ok ? `Token: app "${i.app}" · ${i.vence ? `vence ${new Date(i.vence * 1000).toISOString().slice(0, 10)}` : 'no vence'}` : `✖ Meta no acepta el token: ${i.error || 'caducado o revocado'}`);
if (i.ok) for (const p of ['ads_read', 'ads_management', 'business_management']) console.log(i.scopes.includes(p) ? `✔ ${p}: el token lo trae` : `✖ ${p}: el token NO lo trae`);
try {
  const lista = (await graphCall('GET', 'me/adaccounts', { fields: 'account_id,name,currency,account_status', limit: '100' }, token)).data || [];
  console.log(lista.length ? `Cuentas que ve (${lista.length}):` : '✖ No tiene ninguna cuenta publicitaria asignada.');
  for (const a of lista) console.log(`  · ${a.name} · ${a.account_id} · ${a.currency}${a.account_status === 1 ? '' : ` · estado ${a.account_status}`}`);
} catch (e) { console.log(`✖ Lista de cuentas: ${corto(e)}`); }
const lee = async (id) => {
  try {
    const g = (await graphCall('GET', `act_${id}/insights`, { date_preset: 'last_7d', fields: 'spend' }, token)).data?.[0];
    console.log(`✔ ${id}: se puede leer · gasto de 7 días: $${g?.spend || 0}`);
    return true;
  } catch (e) { console.log(`✖ ${id}: ${corto(e)}`); return false; }
};
console.log(`Guardada en el panel: ${elegida || 'ninguna'}`);
const usar = op('usar'), ok = {};
for (const id of new Set([elegida, op('cuenta'), usar].filter((x) => /^\d{5,20}$/.test(x)))) ok[id] = await lee(id);
if (usar) {
  if (!ok[usar]) fin('No cambié la cuenta del panel.', 1);
  db.updateClient(c.id, { config: { ...c.config, anuncios: { ...ajustes(c), cuenta: `act_${usar}` } } });
  fin(`✔ El panel ya usa la cuenta ${usar}. Recarga la página de Anuncios.`);
}
fin('No cambié nada.');
