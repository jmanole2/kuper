// Dice en qué cuenta publicitaria quedó el público de una marca y da el enlace directo. No cambia nada ni imprime el token.
//   node scripts/ver-publicos.js [--slug=kuper-media]
import * as db from '../src/db.js';
import { config } from '../src/config.js';
import { ajustes, publicos } from '../src/anuncios.js';

const slug = process.argv.find((a) => a.startsWith('--slug='))?.slice(7) || 'kuper-media';
const fin = (t, c = 0) => { console.log(t); process.exit(c); };
const c = db.listClients().find((x) => x.slug === slug);
if (!c) fin(`✖ No existe la marca ${slug}`, 1);
const cuenta = ajustes(c).cuenta, token = db.clientCredentials(c).meta?.ads_token;
if (!cuenta) fin('✖ La marca no tiene cuenta publicitaria elegida. Panel → Anuncios → Cuenta publicitaria de Meta → Guardar.', 1);
if (!token) fin('✖ Falta el token de anuncios.', 1);
const leer = async (ruta, campos) => {
  const r = await fetch(`https://graph.facebook.com/${config.metaGraphVersion}/${ruta}?${new URLSearchParams({ fields: campos, limit: '50', access_token: token })}`, { signal: AbortSignal.timeout(20000) });
  const j = await r.json();
  if (j.error) fin(`✖ Meta contestó: ${String(j.error.message).replaceAll(token, '…')}`, 1);
  return j;
};
const act = await leer(cuenta, 'name');
console.log(`Cuenta elegida en el panel: ${act.name} (${cuenta.replace('act_', '')})`);
const guardados = Object.values(publicos(c));
console.log(guardados.length ? `El panel tiene registrado: ${guardados.map((p) => `${p.id} · ${p.contactos} contactos`).join(' | ')}` : 'El panel todavía no ha creado ningún público.');
const l = (await leer(`${cuenta}/customaudiences`, 'id,name,operation_status')).data || [];
console.log(l.length ? `Públicos en Meta:\n${l.map((p) => `  ✔ ${p.name} · ${p.operation_status?.description || ''}`).join('\n')}` : 'En Meta no hay ningún público en esa cuenta.');
fin(`Ábrelo aquí: https://adsmanager.facebook.com/adsmanager/audiences?act=${cuenta.replace('act_', '')}`);
