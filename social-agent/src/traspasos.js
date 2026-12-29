// Traspasos del agente al equipo. Cuando el agente de WhatsApp avisa que una conversación necesita a una persona
// ("pide hablar con alguien", "requiere atención"…), queda un traspaso abierto hasta que alguien del equipo le
// escriba al cliente, marquen el lead como cerrado o lo den por atendido desde el chat.
// Mientras siga abierto, dentro del horario del equipo se vuelve a avisar cada `cada_min` minutos (30 por omisión)
// a la persona asignada: notificación del panel, correo y, si hay plantilla aprobada, WhatsApp a su celular con el
// link del chat. Fuera de horario no se avisa (salvo un cliente en la puerta); el primer recordatorio sale al abrir el equipo.
//
// client.config.equipo.traspasos = { activo, cada_min, plantilla, idioma, celular }
//   celular: a quién avisar cuando el lead no tiene asesor (o el asesor no tiene celular).
// users.celular: celular de cada asesor.
// La plantilla (categoría Utilidad) recibe {{1}} nombre de quien atiende, {{2}} quién espera y {{3}} el link.
// Sale del WhatsApp de la marca o, si existe AVISOS_WA_MARCA (id de una marca), del WhatsApp de esa marca.
import * as db from './db.js';
import { config } from './config.js';
import { sendMail, smtpConfigured } from './notify.js';
import { enHorarioEquipo } from './embudo.js';
import * as push from './push.js';

export const hooks = { send: (m) => sendMail(m), plantilla: null, ahora: () => new Date() }; // pruebas
export const MAX_HORAS = 72; // después de 3 días sin respuesta se deja de recordar

export function ajustes(client) {
  const t = client?.config?.equipo?.traspasos || {};
  return { activo: t.activo === true, // cada marca lo activa en Equipo
    cada_min: Math.min(240, Math.max(5, Number(t.cada_min) || 30)),
    plantilla: String(t.plantilla || '').trim(), idioma: String(t.idioma || 'es_MX'), celular: limpiarCel(t.celular) };
}
export function limpiarCel(x) {
  const n = String(x || '').replace(/\D/g, '');
  return n.length === 10 ? `52${n}` : n.length >= 11 && n.length <= 15 ? n : '';
}
export function guardar(client, b = {}) {
  const t = { activo: b.traspasos_activo === '1', cada_min: Math.min(240, Math.max(5, Number(b.traspasos_cada_min) || 30)),
    plantilla: String(b.traspasos_plantilla || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 120),
    idioma: String(b.traspasos_idioma || 'es_MX').slice(0, 10), celular: limpiarCel(b.traspasos_celular) };
  return t;
}

// No todo aviso es un traspaso: registros, reservas, citas, pedidos y demos solo informan (nadie quedó de escribirles).
const INFORMA = /^\W*(llamada: agend|nuev[oa]s? (registro|demo|cita|reserva|pedido|venta|lead)|pedido nuevo|sala .*por confirmar|cita (agendada|registrada|confirmada|nueva)|llamada agendada|agend[oó]|cambi[oó] su|listo para diagn|seguimiento acordado para)/i;
// En horario del equipo el agente avisa cada mensaje ("Te escribió: contéstale desde el panel"). También se recuerda, pero si
// el agente contesta por el equipo (respaldo a los 30 min) queda atendido.
export const esEspera = (titulo) => /cont[eé]stale desde el panel/i.test(String(titulo || ''));
// "¿Eres una IA?": el equipo tiene 5 minutos para tomarlo; si no, contesta el agente y queda atendido.
export const esPreguntaIA = (titulo) => /^pregunta si habla con una ia/i.test(String(titulo || ''));
// Estos se recuerdan cada 5 minutos aunque la marca tenga un ritmo más lento: nadie más les puede contestar.
const CADA_5 = /^mand[oó] un (audio|video)\b/i;
const cadaMin = (t, aj) => (CADA_5.test(String(t.titulo || '')) ? Math.min(5, aj.cada_min) : aj.cada_min);
export const esTraspaso = (body = {}) => (typeof body.traspaso === 'boolean' ? body.traspaso : esEspera(body.titulo) || body.origen !== 'web' && !INFORMA.test(String(body.titulo || '')) && !INFORMA.test(String(body.texto || '')));

let listo = false;
const d = () => {
  if (!listo) {
    listo = true;
    const g = db.getDb();
    g.exec(`CREATE TABLE IF NOT EXISTS traspasos (
      id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE, lead_id INTEGER NOT NULL,
      titulo TEXT, creado_at TEXT NOT NULL, ultimo_aviso_at TEXT NOT NULL, avisos INTEGER NOT NULL DEFAULT 1,
      cerrado_at TEXT, cierre TEXT);
    CREATE INDEX IF NOT EXISTS traspasos_abiertos ON traspasos(client_id, cerrado_at);
    CREATE INDEX IF NOT EXISTS traspasos_lead ON traspasos(lead_id, cerrado_at);`);
    const cols = g.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
    if (!cols.includes('celular')) g.exec('ALTER TABLE users ADD COLUMN celular TEXT');
  }
  return db.getDb();
};
const iso = (t) => new Date(t).toISOString().replace('T', ' ').slice(0, 19);
const utc = (s) => new Date(`${String(s).replace(' ', 'T')}Z`);
const link = (leadId) => `${config.publicBaseUrl}/app/leads/${leadId}/chat`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nombreDe = (l) => String(l?.nombre || l?.telefono || l?.usuario || 'Un cliente');

export const abierto = (clientId, leadId) => d().prepare('SELECT * FROM traspasos WHERE client_id = ? AND lead_id = ? AND cerrado_at IS NULL ORDER BY id DESC LIMIT 1').get(clientId, Number(leadId)) || null;
export const abiertos = (clientId) => d().prepare(`SELECT t.*, l.nombre, l.telefono, l.usuario, l.asignado_id FROM traspasos t JOIN leads l ON l.id = t.lead_id
  WHERE t.client_id = ? AND t.cerrado_at IS NULL ORDER BY t.creado_at`).all(clientId);
export const setCelular = (client, userId, cel) => d().prepare('UPDATE users SET celular = ? WHERE id = ? AND client_id = ?').run(limpiarCel(cel) || null, Number(userId), client.id);
export const celulares = (clientId) => Object.fromEntries(d().prepare('SELECT id, celular FROM users WHERE client_id = ?').all(clientId).map((u) => [u.id, u.celular || '']));

/** El agente avisó que la conversación necesita a una persona: abre el traspaso (o lo deja como está si ya había uno). */
export async function abrir(client, lead, titulo = '', { ahora = hooks.ahora(), urgente = false } = {}) {
  if (!lead?.id || !ajustes(client).activo) return null;
  const ya = abierto(client.id, lead.id);
  const avisar = () => whatsapp(client, lead.asignado_id ? db.getUser(lead.asignado_id) : null, [{ ...lead, lead_id: lead.id }]).catch(() => {});
  if (ya && (esEspera(titulo) || !titulo)) return ya; // un mensaje más no cambia lo que ya estaba pendiente
  if (ya && esPreguntaIA(titulo) && !esEspera(ya.titulo)) { await avisar(); return ya; } // ya esperaba a una persona: eso sigue pendiente aunque conteste el agente
  if (ya) {
    const sube = esEspera(ya.titulo); // solo esperaba respuesta y ahora sí es un pase al equipo: cuenta desde este momento
    d().prepare('UPDATE traspasos SET titulo = ?, creado_at = ?, ultimo_aviso_at = ? WHERE id = ?').run(String(titulo).slice(0, 160), sube ? iso(ahora) : ya.creado_at, sube ? iso(ahora) : ya.ultimo_aviso_at, ya.id);
    if (urgente || (sube && enHorarioEquipo(client, ahora.getTime()))) await avisar();
    return abierto(client.id, lead.id);
  }
  const r = d().prepare('INSERT INTO traspasos (client_id, lead_id, titulo, creado_at, ultimo_aviso_at) VALUES (?, ?, ?, ?, ?)')
    .run(client.id, lead.id, String(titulo || '').slice(0, 160), iso(ahora), iso(ahora));
  // El correo y la notificación del aviso ya salieron (avisos-agente); aquí solo el WhatsApp a quien atiende.
  if (urgente || (!esEspera(titulo) && enHorarioEquipo(client, ahora.getTime()))) await avisar();
  return d().prepare('SELECT * FROM traspasos WHERE id = ?').get(r.lastInsertRowid);
}
export function cerrar(clientId, leadId, cierre = 'a_mano') {
  return d().prepare("UPDATE traspasos SET cerrado_at = datetime('now'), cierre = ? WHERE client_id = ? AND lead_id = ? AND cerrado_at IS NULL").run(cierre, clientId, Number(leadId)).changes;
}
/** ¿Ya lo atendió alguien? Un mensaje del equipo después del traspaso, o el lead cerrado. */
function atendido(t) {
  const l = db.getLead(t.client_id, t.lead_id);
  if (!l) return 'borrado';
  if (l.resultado) return 'cerrado';
  return d().prepare("SELECT 1 FROM lead_mensajes WHERE lead_id = ? AND rol IN ('humano', ?) AND datetime(created_at) >= datetime(?) LIMIT 1").get(t.lead_id, esEspera(t.titulo) || esPreguntaIA(t.titulo) ? 'agente' : 'humano', t.creado_at) ? 'contestado' : '';
}

/** Cada minuto: cierra los atendidos y, en horario, vuelve a avisar de los que siguen sin respuesta. */
export async function revisar(client, { ahora = hooks.ahora() } = {}) {
  const aj = ajustes(client);
  if (!aj.activo) return { recordados: 0 };
  const pendientes = [];
  for (const t of abiertos(client.id)) {
    const fin = (esTraspaso({ titulo: t.titulo }) ? '' : 'solo_informa') || atendido(t) || ((ahora - utc(t.creado_at)) / 3600000 > MAX_HORAS ? 'vencido' : '');
    if (fin) { cerrar(client.id, t.lead_id, fin); continue; }
    if ((ahora - utc(t.ultimo_aviso_at)) / 60000 >= cadaMin(t, aj)) pendientes.push(t);
  }
  if (!pendientes.length || !enHorarioEquipo(client, ahora.getTime())) return { recordados: 0 };
  // Un recordatorio por persona con todos sus pendientes (no uno por cliente cada media hora).
  const porAsesor = new Map();
  for (const t of pendientes) { const k = t.asignado_id || 0; if (!porAsesor.has(k)) porAsesor.set(k, []); porAsesor.get(k).push(t); }
  const marcar = d().prepare('UPDATE traspasos SET ultimo_aviso_at = ?, avisos = avisos + 1 WHERE id = ?');
  for (const [asesorId, lista] of porAsesor) {
    const asesor = asesorId ? db.getUser(asesorId) : null;
    for (const t of lista) {
      marcar.run(iso(ahora), t.id);
      const min = Math.round((ahora - utc(t.creado_at)) / 60000);
      push.avisar(client, { titulo: `🔔 ${nombreDe(t)} sigue esperando (${espera(min)})`, texto: 'Está esperando que alguien del equipo le conteste.', url: `/app/leads/${t.lead_id}/chat`, lead: { id: t.lead_id, asignado_id: /en la puerta/i.test(t.titulo || '') ? null : t.asignado_id } }).catch(() => {});
    }
    await correo(client, asesor, lista, ahora).catch((e) => db.logEvent({ clientId: client.id, tipo: 'traspaso_error', detalle: `correo: ${e.message}` }));
    await whatsapp(client, asesor, lista).catch(() => {});
    db.logEvent({ clientId: client.id, tipo: 'traspaso_recordatorio', detalle: `${asesor?.nombre || 'Equipo'}: ${lista.map(nombreDe).join(', ')}`.slice(0, 300) });
  }
  return { recordados: pendientes.length };
}
const espera = (min) => (min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 6) / 10} h` : `${Math.round(min / 144) / 10} días`);

async function correo(client, asesor, lista, ahora) {
  const para = [asesor?.activo ? asesor.email : '', String(client.config.notificaciones?.email || '').trim()].filter(Boolean).join(', ');
  if (!para || !smtpConfigured()) return;
  const filas = lista.map((t) => ({ t, min: Math.round((ahora - utc(t.creado_at)) / 60000) }));
  const asunto = lista.length === 1 ? `🔔 ${nombreDe(lista[0])} sigue esperando respuesta del equipo` : `🔔 ${lista.length} clientes siguen esperando respuesta del equipo`;
  await hooks.send({ to: para, subject: asunto.slice(0, 140),
    text: `${asesor ? `${asesor.nombre}: ` : ''}están esperando respuesta del equipo y nadie les ha contestado.\n\n${filas.map(({ t, min }) => `• ${nombreDe(t)} (${espera(min)}): ${link(t.lead_id)}`).join('\n')}\n\nSe vuelve a avisar cada ${Math.min(...lista.map((t) => cadaMin(t, ajustes(client))))} min en horario hasta que alguien les escriba.`,
    html: `<p>${asesor ? `<b>${esc(asesor.nombre)}</b>: ` : ''}están esperando respuesta del equipo y nadie les ha contestado.</p><ul>${filas.map(({ t, min }) => `<li><a href="${esc(link(t.lead_id))}"><b>${esc(nombreDe(t))}</b></a> · esperando ${espera(min)}${t.titulo ? ` · ${esc(t.titulo)}` : ''}</li>`).join('')}</ul><p style="color:#888;font-size:12px">Se vuelve a avisar cada ${Math.min(...lista.map((t) => cadaMin(t, ajustes(client))))} min en horario hasta que alguien les escriba desde el panel o se cierre el lead.</p>` });
}

/** WhatsApp a quien atiende (su celular o el general de la marca) con una plantilla aprobada. */
async function whatsapp(client, asesor, lista) {
  const aj = ajustes(client);
  const cel = limpiarCel(asesor?.celular) || aj.celular;
  if (!aj.plantilla || !cel || !lista.length) return false;
  const desde = process.env.AVISOS_WA_MARCA ? db.getClient(Number(process.env.AVISOS_WA_MARCA)) || client : client;
  const quien = lista.length === 1 ? nombreDe(lista[0]) : `${nombreDe(lista[0])} y ${lista.length - 1} más`;
  const url = lista.length === 1 ? link(lista[0].lead_id) : `${config.publicBaseUrl}/app/equipo`;
  const enviar = hooks.plantilla || (await import('./difusion.js')).enviarPlantilla;
  try {
    await enviar(desde, { telefono: cel, plantilla: aj.plantilla, idioma: aj.idioma, vals: [String(asesor?.nombre || 'equipo').split(/\s+/)[0], quien.slice(0, 60), url] });
    return true;
  } catch (e) {
    db.logEvent({ clientId: client.id, tipo: 'traspaso_error', detalle: `WhatsApp a ${asesor?.nombre || 'equipo'}: ${e.message}`.slice(0, 300) });
    return false;
  }
}
