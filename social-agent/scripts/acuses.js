// Crea la marca de los acuses de noche (src/acuses.js), apagada, y dice dónde configurarla y conectar el número.
//   node --env-file=.env scripts/acuses.js mis-noches "Mis noches"
import { config } from '../src/config.js';
import * as db from '../src/db.js';
import { randomToken } from '../src/crypto.js';

const slug = String(process.argv[2] || '').trim().toLowerCase(), nombre = String(process.argv[3] || slug).trim();
if (!/^[a-z0-9-]{2,40}$/.test(slug)) { console.error('Uso: scripts/acuses.js <slug> "<Nombre>"'); process.exit(1); }
let c = db.listClients().find((x) => x.slug === slug);
if (c && !c.config?.acuses) { console.error(`"${slug}" ya es otra marca del panel: usa otro nombre.`); process.exit(1); }
if (!c) c = db.createClient({ slug, nombre, perfil: { cliente: nombre, pilares_de_contenido: [] }, config: { plan: { servicios: { redes: false, chat: true, agenda: false, llamadas: false, videollamadas: false } }, acuses: { modo: 'apagado' } },
  credentials: { api_key: randomToken(24), agente_url: `${config.publicBaseUrl}/acuses/${slug}` } });
console.log(`Listo (${slug}), estado: ${c.config.acuses.modo || 'apagado'}.\n1. Contactos y frases: ${config.publicBaseUrl}/admin/clientes/${c.id}/acuses\n2. Conectar WhatsApp:  ${config.publicBaseUrl}/admin/clientes/${c.id}/agente`);
