// Llamadas del agente de voz (Retell): cada llamada que termina llega aquí desde el agente de llamadas,
// se guarda con su resumen y su transcripción, y la persona queda como lead (origen "llamada").
import fs from 'node:fs';
import path from 'node:path';
import * as db from './db.js';
import { localDate } from './schedule.js';
import { config } from './config.js';
import { numerosEnCifras } from './numeros.js';

const getDb = () => db.getDb();
export const TIPOS = { web: 'Prueba web', entrante: 'Entrante', saliente: 'Saliente' };

export function ensureTables() {
  getDb().exec(`CREATE TABLE IF NOT EXISTS llamadas (
    id INTEGER PRIMARY KEY,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    call_id TEXT NOT NULL,
    lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
    tipo TEXT NOT NULL DEFAULT 'web',
    inicio TEXT NOT NULL,
    duracion_s INTEGER NOT NULL DEFAULT 0,
    resumen TEXT,
    cita INTEGER NOT NULL DEFAULT 0,
    transcripcion_json TEXT NOT NULL DEFAULT '[]',
    nombre TEXT, telefono TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (client_id, call_id))`);
  const cols = getDb().prepare('PRAGMA table_info(llamadas)').all().map((c) => c.name);
  for (const c of ['nombre', 'telefono', 'grabacion_ruta', 'grabacion_mime']) if (!cols.includes(c)) getDb().exec(`ALTER TABLE llamadas ADD COLUMN ${c} TEXT`);
}

const txt = (v, n) => (v == null ? null : String(v).trim().slice(0, n) || null);

/**
 * Registra una llamada terminada. Es idempotente: si la misma call_id llega dos veces, no se duplica.
 * body: { call_id, tipo, inicio, duracion_s, telefono, nombre, email, resumen, cita, transcripcion: [{ rol: 'lead'|'agente', texto }] }
 */
export function registrar(client, body = {}, { sinLead = false } = {}) {
  ensureTables();
  const callId = txt(body.call_id, 120);
  if (!callId) throw new Error('Falta call_id');
  const previa = getDb().prepare('SELECT * FROM llamadas WHERE client_id = ? AND call_id = ?').get(client.id, callId);
  if (previa) return { llamada: previa, nueva: false };

  const inicio = new Date(body.inicio || Date.now());
  if (Number.isNaN(inicio.getTime())) throw new Error('Fecha de inicio no válida');
  const tipo = TIPOS[body.tipo] ? body.tipo : 'web';
  const turnos = (Array.isArray(body.transcripcion) ? body.transcripcion : [])
    .filter((t) => ['lead', 'agente'].includes(t?.rol) && String(t?.texto ?? '').trim())
    .slice(0, 300).map((t) => ({ rol: t.rol, texto: numerosEnCifras(String(t.texto).trim().slice(0, 2000)) }));
  const resumen = body.resumen ? numerosEnCifras(txt(body.resumen, 1500)) : txt(body.resumen, 1500), cita = !!body.cita;

  // Lead: por teléfono (llamadas reales) o por correo (pruebas desde la web). Sin ninguno, la llamada se guarda sin lead.
  let lead = null;
  const ident = { telefono: txt(body.telefono, 30), email: txt(body.email, 120), nombre: txt(body.nombre, 80) };
  if (!sinLead && (ident.telefono || ident.email)) {
    try {
      const antes = getDb().prepare('SELECT COUNT(*) n FROM leads WHERE client_id = ?').get(client.id).n;
      lead = db.upsertLead(client.id, { ...ident, origen: 'llamada', estado: cita ? 'cita' : 'conversacion' });
      const esNuevo = getDb().prepare('SELECT COUNT(*) n FROM leads WHERE client_id = ?').get(client.id).n > antes;
      if (resumen && (esNuevo || !lead.nota)) getDb().prepare('UPDATE leads SET nota = ? WHERE id = ?').run(resumen.slice(0, 300), lead.id);
      const ins = getDb().prepare('INSERT INTO lead_mensajes (lead_id, rol, texto, autor, created_at) VALUES (?, ?, ?, ?, ?)');
      const cuando = inicio.toISOString().replace('T', ' ').slice(0, 19);
      for (const t of turnos) ins.run(lead.id, t.rol, t.texto, 'Llamada', cuando);
    } catch (e) { lead = null; console.error('[llamadas] lead', e.message); }
  }

  const r = getDb().prepare(`INSERT INTO llamadas (client_id, call_id, lead_id, tipo, inicio, duracion_s, resumen, cita, transcripcion_json, nombre, telefono)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(client.id, callId, lead?.id ?? null, tipo, inicio.toISOString(),
    Math.max(0, Math.round(Number(body.duracion_s) || 0)), resumen, cita ? 1 : 0, JSON.stringify(turnos), ident.nombre, ident.telefono);
  db.logEvent({ clientId: client.id, tipo: 'llamada', detalle: `${TIPOS[tipo]} · ${ident.nombre || ident.telefono || ident.email || 'sin datos'}${cita ? ' · agendó cita' : ''}` });
  return { llamada: getDb().prepare('SELECT * FROM llamadas WHERE id = ?').get(Number(r.lastInsertRowid)), nueva: true, lead };
}

export function listar(clientId, limit = 100) {
  ensureTables();
  return getDb().prepare(`SELECT ll.*, COALESCE(l.nombre, ll.nombre) AS nombre, COALESCE(l.telefono, ll.telefono) AS telefono, l.email, l.estado AS lead_estado FROM llamadas ll
    LEFT JOIN leads l ON l.id = ll.lead_id WHERE ll.client_id = ? ORDER BY ll.inicio DESC LIMIT ?`).all(clientId, limit)
    .map((x) => ({ ...x, transcripcion: JSON.parse(x.transcripcion_json || '[]') }));
}

// Grabación de la llamada (el agente de llamadas la baja de Retell y la sube aquí, para escucharla en el panel).
export const MAX_GRABACION = 80 * 1024 * 1024;
const MIME_GRAB = { 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/wave': '.wav', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/ogg': '.ogg', 'audio/webm': '.webm' };
export function guardarGrabacion(client, callId, { mime, buf }) {
  ensureTables();
  const ll = getDb().prepare('SELECT * FROM llamadas WHERE client_id = ? AND call_id = ?').get(client.id, txt(callId, 120));
  if (!ll) throw new Error('Llamada no encontrada.');
  if (!buf?.length) throw new Error('Grabación vacía.');
  if (buf.length > MAX_GRABACION) throw new Error('La grabación pesa más de 80 MB.');
  const m = String(mime || '').split(';')[0].trim().toLowerCase();
  if (!MIME_GRAB[m]) throw new Error(`Tipo de audio no permitido (${m || 'desconocido'}).`);
  const dir = path.join(config.dataDir, 'grabaciones', String(client.id));
  fs.mkdirSync(dir, { recursive: true });
  const ruta = path.join(dir, `${ll.id}${MIME_GRAB[m]}`);
  fs.writeFileSync(ruta, buf);
  if (ll.grabacion_ruta && ll.grabacion_ruta !== ruta) fs.rmSync(ll.grabacion_ruta, { force: true });
  getDb().prepare('UPDATE llamadas SET grabacion_ruta = ?, grabacion_mime = ? WHERE id = ?').run(ruta, m, ll.id);
  return { id: ll.id, bytes: buf.length };
}
export function grabacion(clientId, id) {
  ensureTables();
  const ll = getDb().prepare('SELECT id, grabacion_ruta, grabacion_mime, inicio FROM llamadas WHERE client_id = ? AND id = ?').get(clientId, Number(id));
  return ll?.grabacion_ruta && fs.existsSync(ll.grabacion_ruta) ? ll : null;
}

/** Llamadas de un mes ('YYYY-MM', hora de México). */
export function delMes(clientId, mes) {
  ensureTables();
  const filas = getDb().prepare('SELECT inicio, duracion_s, cita FROM llamadas WHERE client_id = ?').all(clientId)
    .filter((x) => localDate(new Date(x.inicio), config.timezone).startsWith(mes));
  return { llamadas: filas.length, minutos: Math.round(filas.reduce((n, x) => n + x.duracion_s, 0) / 60), citas: filas.filter((x) => x.cita).length };
}
