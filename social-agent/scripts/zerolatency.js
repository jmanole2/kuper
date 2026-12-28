// Marca de Zero Latency CDMX en el panel: la crea si no existe y la conecta con su agente (que corre en este servidor).
// Lo usa deploy/zerolatency/instalar.py: imprime en JSON lo que va al .env del agente (llave incluida), así que NO se corre a mano.
// No pisa lo que el equipo ya editó en el panel (información, horario ni preguntas de control).
//   node --env-file=.env scripts/zerolatency.js --puerto 3430
// Con --pruebas (este sí se corre a mano) le hace las preguntas de control al agente con la IA real, sin mandar nada a nadie:
//   node --env-file=.env scripts/zerolatency.js --pruebas
import fs from 'node:fs';
import * as db from '../src/db.js';
import * as conoc from '../src/conocimiento.js';
import { config } from '../src/config.js';
import { randomToken } from '../src/crypto.js';

if (process.argv.includes('--pruebas')) {
  db.openDb();
  const m = db.listClients().find((x) => x.slug === 'zero-latency');
  if (!m) { console.error('Falta instalar el agente (deploy/zerolatency/instalar.py).'); process.exit(1); }
  const { correr } = await import('../src/pruebas-agente.js');
  const r = await correr(m, { motivo: 'instalación', refrescar: true });
  for (const x of r?.resultados || []) console.log(`${x.aprobada ? '✔' : '✖'} ${x.pregunta}\n   → ${x.respuesta.replace(/\n+/g, ' / ')}${x.aprobada ? '' : `\n   OJO: ${x.comentario}`}`);
  console.log(`\n${r?.aprobadas ?? 0} de ${r?.total ?? 0} bien`);
  process.exit(0);
}
const puerto = Number(process.argv[process.argv.indexOf('--puerto') + 1]);
if (!Number.isInteger(puerto) || puerto < 1024 || puerto > 65535) { console.error('Falta --puerto.'); process.exit(1); }
const de = (f) => fs.readFileSync(new URL(`../deploy/zerolatency/${f}`, import.meta.url), 'utf8');
const slug = 'zero-latency', local = `http://127.0.0.1:${puerto}`;
db.openDb();
let c = db.listClients().find((x) => x.slug === slug), estado = 'ya existía';
if (!c) {
  c = db.createClient({ slug, nombre: 'Zero Latency CDMX', perfil: { cliente: 'Zero Latency CDMX', pilares_de_contenido: [] }, credentials: {},
    config: { plan: { servicios: { redes: false, chat: true, agenda: false, llamadas: false, videollamadas: false } } } });
  estado = 'nueva';
}
const creds = db.clientCredentials(c), api_key = creds.api_key || randomToken(24);
const publica = creds.agente_url && !/^http:\/\/127\.0\.0\.1:/.test(creds.agente_url); // ya tiene su dirección pública: no se toca
db.updateClient(c.id, { credentials: { ...creds, api_key, agente_url: publica ? creds.agente_url : local },
  config: { ...c.config, ia_modo: c.config?.ia_modo || 'siempre', horario_equipo: c.config?.horario_equipo || { dias: [2, 3, 4, 5, 6, 0], de: 12, a: 20 },
    pruebas_agente: c.config?.pruebas_agente?.length ? c.config.pruebas_agente : JSON.parse(de('pruebas.json')).map((x, i) => ({ id: `zl${i + 1}`, ...x })) } });
if (!conoc.actual(c.id)?.texto) conoc.guardar(c.id, { texto: de('conocimiento.md') }, 'Kuper');
db.logEvent({ clientId: c.id, tipo: 'agente_local', detalle: `agente de WhatsApp en el puerto ${puerto}` });
process.stdout.write(`${JSON.stringify({ slug, nombre: c.nombre, estado, api_key, panel_url: `${config.publicBaseUrl}/api/${slug}`, probar: `${config.publicBaseUrl}/admin/clientes/${c.id}/agente/probar` })}\n`);
