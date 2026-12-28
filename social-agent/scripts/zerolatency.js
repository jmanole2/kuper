// Marca de Zero Latency CDMX en el panel: la crea si no existe y la conecta con su agente (que corre en este servidor).
// Lo usa deploy/zerolatency/instalar.py: imprime en JSON lo que va al .env del agente (llave incluida), así que NO se corre a mano.
// No pisa lo que el equipo ya editó en el panel (información, horario ni preguntas de control).
//   node --env-file=.env scripts/zerolatency.js --puerto 3430
// Con --pruebas (este sí se corre a mano) le hace las preguntas de control al agente con la IA real, sin mandar nada a nadie:
//   node --env-file=.env scripts/zerolatency.js --pruebas
import fs from 'node:fs';
import * as db from '../src/db.js';
import * as conoc from '../src/conocimiento.js';
import path from 'node:path';
import { config, mediaDir } from '../src/config.js';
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
  // Secciones completas que se agregan si faltan, y líneas sueltas que se corrigen.
  const base = de('conocimiento.md'), seccion = (t) => { const i = base.indexOf(`## ${t}`), f = base.indexOf('\n## ', i + 3); return base.slice(i, f < 0 ? undefined : f).trim(); };
  let nuevo = k.texto.replace(/\$ ?940(?!\d)/g, '$$945').replace(' En el sistema de reservas puede salir en $945.', '').replace('- Cancelaciones, cambios y reembolsos.', '- Reembolsos y casos especiales de una reserva ya hecha.')
    .replace('- Edad mínima: no la digas, la confirma el equipo.', '- Desde 6 años. Menores de 6 años: con amabilidad di que todavía no pueden jugar.').replace('facturas, edad mínima de Hero Zone y promociones', 'facturas y promociones');
  const cambiadas = [];
  for (const t of ['Reservar y pagar', 'Grupos de más de 8 personas', 'Cambios y cancelaciones', 'Promoción de cumpleaños: el cumpleañero no paga', 'Lo confirma el equipo (no lo contestes tú)']) {
    const i = nuevo.indexOf(`## ${t}`), f = i < 0 ? -1 : nuevo.indexOf('\n## ', i + 3), va = seccion(t);
    if (i >= 0 && nuevo.slice(i, f < 0 ? undefined : f).trim() === va) continue;
    nuevo = (i < 0 ? `${nuevo.trim()}\n\n${va}` : `${nuevo.slice(0, i)}${va}\n${f < 0 ? '' : nuevo.slice(f)}`).trim(); cambiadas.push(t);
  }
  if (!/desde 6 años/i.test(nuevo)) nuevo += '\n\n## Edad en Hero Zone\n- Desde 6 años.';
  if (nuevo === k.texto) console.log('· La información ya estaba al día.');
  else { conoc.guardar(m.id, { texto: nuevo, datos: k.datos }, 'Kuper'); console.log(`✔ Información al día${cambiadas.length ? `. Secciones puestas: ${cambiadas.join(' · ')}` : ''}`); }
  const eq = m.config.equipo || {}, nuevas = JSON.parse(de('pruebas.json'));
  // Imagen que el agente manda cuando preguntan por cumpleaños (se puede quitar o cambiar en el panel, Lo que sabe tu agente).
  const archivos = Array.isArray(m.config.archivos_agente) ? m.config.archivos_agente : [], imagen = path.join(mediaDir(), 'zl-cumpleanero.jpg');
  fs.mkdirSync(mediaDir(), { recursive: true }); fs.copyFileSync(new URL('../deploy/zerolatency/cumpleanero.jpg', import.meta.url), imagen);
  const cumple = { id: 'zlcumple', nombre: 'El cumpleañero no paga', cuando: 'en cuanto pregunten por cumpleaños o festejos (solo arena Zero Latency; no para Hero Zone ni menores de 10 años)', archivo: imagen, tipo: 'image', original: 'cumpleanero.jpg', subido: new Date().toISOString() };
  db.updateClient(m.id, { config: { ...m.config, archivos_agente: [...archivos.filter((x) => x.id !== 'zlcumple'), cumple],
    ...(dato.correo ? { notificaciones: { ...(m.config.notificaciones || {}), email: dato.correo.toLowerCase() } } : {}),
    ...(dato.celular ? { equipo: { ...eq, traspasos: { ...(eq.traspasos || {}), activo: true, celular: limpiarCel(dato.celular) } } } : {}),
    pruebas_agente: (m.config.pruebas_agente || []).map((x) => { const n = nuevas.find((y) => y.pregunta === x.pregunta); return n && /^zl\d+n?$/.test(x.id) ? { ...x, ...n } : x; })
      .concat(nuevas.map((n, i) => ({ id: `zl${i + 1}n`, ...n })).filter((n) => !(m.config.pruebas_agente || []).some((x) => x.pregunta === n.pregunta))).slice(0, 20) } });
  m = db.getClient(m.id);
  console.log(`✔ Imagen de cumpleaños lista (${m.config.archivos_agente.length} archivo(s)) · ${m.config.pruebas_agente.length} preguntas de control`);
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
