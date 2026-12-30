// Elige las líneas gráficas de una marca: node scripts/lineas.js [--slug=kuper-media] [luz color papel eclipse]  (sin nombres = todas)
import * as db from '../src/db.js';
import { LINEAS } from '../src/animator/lineas.js';

const args = process.argv.slice(2), slug = args.find((a) => a.startsWith('--slug='))?.slice(7) || 'kuper-media';
const pedidas = args.filter((a) => !a.startsWith('--')), mala = pedidas.find((l) => !Object.hasOwn(LINEAS, l));
const c = db.listClients().find((x) => x.slug === slug);
if (!c || mala) { console.log(mala ? `✖ No existe la línea ${mala}. Hay: ${Object.keys(LINEAS).join(', ')}` : `✖ No existe la marca ${slug}`); process.exit(1); }
const lineas = pedidas.length ? pedidas : Object.keys(LINEAS);
db.updateClient(c.id, { perfil: { ...c.perfil, lineas_graficas: lineas } });
console.log(`✔ ${c.nombre} usa: ${db.getClient(c.id).perfil.lineas_graficas.map((l) => LINEAS[l].nombre).join(', ')}`);
