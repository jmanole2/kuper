// Pide a Meta los contactos y el historial de chats de la app de WhatsApp Business de una marca conectada con
// coexistencia. Meta los manda por webhook al agente de la marca, que los reenvía al panel (/api/<marca>/wa-sync).
// Solo funciona en las primeras 24 horas después de conectar, y cada uno se acepta una sola vez. No imprime tokens.
//
//   sudo -u agente /opt/agente-social/node/bin/node --env-file=.env scripts/whatsapp-historial.js --slug inhouse-work [--solo history | --ordenar]
import * as db from '../src/db.js';
import { pedirHistorial } from '../src/whatsappSignup.js';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : ''; };
db.openDb();
const c = db.listClients().find((x) => x.slug === arg('slug') || String(x.id) === arg('slug'));
if (!c) { console.error(`No existe la marca "${arg('slug')}". Marcas: ${db.listClients().map((x) => x.slug).join(', ')}`); process.exit(1); }
if (process.argv.includes('--ordenar')) { // no pide nada a Meta: solo acomoda la lista por la fecha del último mensaje
  const { reordenar } = await import('../src/historialWa.js');
  console.log(`✔ ${c.nombre}: ${reordenar(c.id)} chats acomodados por su último mensaje`); process.exit(0);
}
const r = await pedirHistorial(c, arg('solo') ? [arg('solo')] : undefined);
for (const [tipo, x] of Object.entries(r)) console.log(`${x.ok ? '✔' : '✖'} ${tipo === 'history' ? 'Historial de chats' : 'Contactos'}: ${x.ok ? 'pedido a Meta' : x.error}`);
console.log('\nLlegan en unos minutos (el historial puede tardar más). Ver avance: journalctl -u agente-social -f | grep -i "wa-sync\\|historial"');
