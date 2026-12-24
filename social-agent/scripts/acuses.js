// Crea la marca de los acuses de noche (src/acuses.js), apagada, y dice dónde configurarla y conectar el número.
//   node --env-file=.env scripts/acuses.js mis-noches "Mis noches"
// Con --cargar lee los datos por la entrada (nunca van en el repositorio) y con --probar clasifica mensajes de ejemplo con la
// IA real, sin mandar nada. Cargar no cambia el estado (apagado/ensayo/encendido) ni las frases ya guardadas:
//   correo: yo@correo.com
//   urgencias: Nombre | 55 1234 5678
//   reenviar: si
//   Ana | 55 1234 5678 | cliente
import fs from 'node:fs';
import { config } from '../src/config.js';
import * as db from '../src/db.js';
import * as acuses from '../src/acuses.js';
import { randomToken } from '../src/crypto.js';

const args = process.argv.slice(2), op = new Set(args.filter((a) => a.startsWith('--'))), pos = args.filter((a) => !a.startsWith('--'));
const slug = String(pos[0] || '').trim().toLowerCase(), nombre = String(pos[1] || slug).trim();
if (!/^[a-z0-9-]{2,40}$/.test(slug)) { console.error('Uso: scripts/acuses.js <slug> "<Nombre>" [--cargar] [--probar]'); process.exit(1); }
let c = db.listClients().find((x) => x.slug === slug);
if (c && !c.config?.acuses) { console.error(`"${slug}" ya es otra marca del panel: usa otro nombre.`); process.exit(1); }
if (!c) c = db.createClient({ slug, nombre, perfil: { cliente: nombre, pilares_de_contenido: [] }, config: { plan: { servicios: { redes: false, chat: true, agenda: false, llamadas: false, videollamadas: false } }, acuses: { modo: 'apagado' } },
  credentials: { api_key: randomToken(24), agente_url: `${config.publicBaseUrl}/acuses/${slug}` } });

if (op.has('--cargar')) {
  const lineas = fs.readFileSync(0, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean), dato = {};
  const contactos = lineas.filter((l) => { const m = l.match(/^(correo|urgencias|reenviar)\s*:\s*(.*)$/i); if (m) dato[m[1].toLowerCase()] = m[2]; return !m; });
  const aj = acuses.ajustes(c), [un = '', ut = ''] = (dato.urgencias ?? `${aj.urgencias.nombre} | ${aj.urgencias.telefono}`).split('|').map((x) => x.trim());
  try {
    acuses.guardar(c, { modo: aj.modo, de: aj.de, a: aj.a, espera: aj.espera, resumen: aj.resumen, email: dato.correo ?? aj.email, contactos: contactos.join('\n'), urg_nombre: un, urg_telefono: ut,
      reenviar: dato.reenviar === undefined ? (aj.reenviar ? '1' : '') : /^s[ií]$/i.test(dato.reenviar) ? '1' : '', ...Object.fromEntries(Object.entries(aj.frases).map(([k, f]) => [`f_${k}`, f.join('\n')])) });
  } catch (e) { console.error(`No se guardó nada: ${e.message}`); process.exit(1); }
  c = db.getClient(c.id);
}
const aj = acuses.ajustes(c);
console.log(`\n${c.nombre}: ${aj.modo.toUpperCase()} · ${aj.contactos.length} contactos · urgencias: ${aj.urgencias.nombre || 'nadie'}${aj.reenviar ? ' (también le llega lo de los clientes)' : ''}`);
for (const x of aj.contactos) console.log(`  ${x.tipo.padEnd(8)} ${x.nombre} (…${x.telefono.slice(-4)}) → "${acuses.frase(aj, x, 'pide')}"`);

if (op.has('--probar')) {
  const casos = [['cliente', 'Hola! me ayudas a cambiar el logo de la página porfa?'], ['cliente', 'Oye se cayó la página y ahorita está corriendo la campaña'], ['cliente', 'Hola cómo vas con el demo?'], ['cliente', 'Mil gracias!! 🙏'],
    ['cliente', 'Te paso los accesos del wordpress'], ['cliente', 'oye estoy hablando contigo o con un bot?'], ['socio', 'amigo cuánto les cobramos por lo de las llamadas?']];
  console.log('\nPruebas con la IA real (no se manda nada):');
  const rs = await Promise.all(casos.map(async ([tipo, t]) => { const p = { nombre: 'Ana', telefono: '525500000000', tipo }; try { const r = await acuses.clasificar(p, [t]); return `${r.categoria.toUpperCase()} → ${r.categoria === 'nada' ? '(no contesta)' : acuses.frase(aj, p, r.categoria, '', r.tema)}`; } catch (e) { return `ERROR: ${e.message}`; } }));
  casos.forEach(([tipo, t], i) => console.log(`  [${tipo}] ${t}\n      ${rs[i]}`));
}
console.log(`\nPágina: ${config.publicBaseUrl}/admin/clientes/${c.id}/acuses\nConectar WhatsApp (todavía no): ${config.publicBaseUrl}/admin/clientes/${c.id}/agente`);
