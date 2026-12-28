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

const de = (f) => fs.readFileSync(new URL(`../deploy/zerolatency/${f}`, import.meta.url), 'utf8');
if (process.argv.includes('--pruebas')) {
  db.openDb();
  const m = db.listClients().find((x) => x.slug === 'zero-latency');
  if (!m) { console.error('Falta instalar el agente (deploy/zerolatency/instalar.py).'); process.exit(1); }
  const { correr } = await import('../src/pruebas-agente.js');
  console.log('Le hago las preguntas una por una; si la IA que califica está saturada, puede tardar varios minutos.');
  const r = await correr(m, { motivo: 'instalación', refrescar: true,
    alTerminar: (x, i, n) => console.log(`${x.aprobada ? '✔' : '✖'} ${i}/${n} ${x.pregunta}\n   → ${x.respuesta.replace(/\n+/g, ' / ')}${x.aprobada ? '' : `\n   OJO: ${x.comentario}`}`) });
  console.log(`\n${r?.aprobadas ?? 0} de ${r?.total ?? 0} bien`);
  process.exit(0);
}
// --ajustes: pone lo que ya confirmó el cliente en la información del agente (sin tocar lo demás; la versión anterior queda en el
// historial) y a dónde llegan los avisos. El correo y el celular van en el comando, nunca en el repositorio:
//   scripts/zerolatency.js --ajustes correo=avisos@marca.com celular=5512345678
if (process.argv.includes('--ajustes')) {
  db.openDb();
  const dato = Object.fromEntries(process.argv.filter((a) => /^(correo|celular)=/.test(a)).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1).trim()]));
  let m = db.listClients().find((x) => x.slug === 'zero-latency');
  const k = m && conoc.actual(m.id), { limpiarCel } = await import('../src/traspasos.js');
  if (!k?.texto) { console.error('La marca todavía no tiene información: corre primero el instalador.'); process.exit(1); }
  if (dato.correo && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(dato.correo)) { console.error('Ese correo no es válido. No cambié nada.'); process.exit(1); }
  if (dato.celular && !limpiarCel(dato.celular)) { console.error('Ese celular no es válido. No cambié nada.'); process.exit(1); }
  console.log(`Marca creada: ${m.created_at}\nVersiones de la información:`);
  for (const v of conoc.versiones(m.id)) console.log(`  ${v.id} · ${v.autor || '-'} · ${v.created_at} · ${v.largo} letras`);
  const base = de('conocimiento.md'), politica = base.slice(base.indexOf('## Cambios y cancelaciones'), base.indexOf('## Lo confirma el equipo')).trim();
  let nuevo = k.texto.replace(/\$ ?940(?!\d)/g, '$$945').replace(' En el sistema de reservas puede salir en $945.', '').replace('- Cancelaciones, cambios y reembolsos.', '- Reembolsos y casos especiales de una reserva ya hecha.');
  if (!nuevo.includes('## Cambios y cancelaciones')) nuevo += `\n\n${politica}`;
  if (nuevo === k.texto) console.log('· La información ya estaba al día.');
  else { conoc.guardar(m.id, { texto: nuevo, datos: k.datos }, 'Kuper'); console.log('✔ Información: Jumanji $945 y sin cambios ni cancelaciones.'); }
  const eq = m.config.equipo || {}, nuevas = JSON.parse(de('pruebas.json'));
  db.updateClient(m.id, { config: { ...m.config,
    ...(dato.correo ? { notificaciones: { ...(m.config.notificaciones || {}), email: dato.correo.toLowerCase() } } : {}),
    ...(dato.celular ? { equipo: { ...eq, traspasos: { ...(eq.traspasos || {}), activo: true, celular: limpiarCel(dato.celular) } } } : {}),
    pruebas_agente: (m.config.pruebas_agente || []).map((x) => { const n = nuevas.find((y) => y.pregunta === x.pregunta); return n && /^zl\d+$/.test(x.id) ? { ...x, ...n } : x; }) } });
  m = db.getClient(m.id);
  console.log(`✔ Avisos por correo: ${m.config.notificaciones?.email || 'nadie todavía'}\n✔ Celular de quien atiende: ${m.config.equipo?.traspasos?.celular ? `termina en ${m.config.equipo.traspasos.celular.slice(-4)}` : 'nadie todavía'}`);
  console.log(`\nCómo empieza la información:\n${nuevo.slice(0, 250)}`);
  process.exit(0);
}
const puerto = Number(process.argv[process.argv.indexOf('--puerto') + 1]);
if (!Number.isInteger(puerto) || puerto < 1024 || puerto > 65535) { console.error('Falta --puerto.'); process.exit(1); }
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
