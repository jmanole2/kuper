// Pone (o muestra) el correo que recibe los avisos de un cliente: leads que piden atención, registros de llamadas, etc.
//   npm run correo-avisos -- <slug> correo@empresa.com[,otro@empresa.com]
//   npm run correo-avisos -- <slug>            (solo muestra el actual)
import * as db from '../src/db.js';

const [slug, correo] = process.argv.slice(2);
const c = db.listClients().find((x) => x.slug === slug);
if (!c) { console.log(`No existe el cliente "${slug}". Slugs: ${db.listClients().map((x) => x.slug).join(', ')}`); process.exit(1); }
if (correo) {
  const lista = correo.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!lista.length || lista.some((x) => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(x))) { console.log('Ese correo no es válido.'); process.exit(1); }
  db.updateClient(c.id, { config: { ...c.config, notificaciones: { ...(c.config.notificaciones || {}), email: lista.join(', ') } } });
}
const n = db.getClient(c.id).config.notificaciones?.email;
console.log(`${c.nombre}: los avisos llegan a ${n || '(nadie todavía)'}`);
