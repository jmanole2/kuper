// Coexistencia de WhatsApp: al conectar un número que ya usaban en la app de WhatsApp Business, Meta manda (una sola vez)
// los contactos de la app (webhook "smb_app_state_sync") y el historial de chats de hasta 6 meses (webhook "history").
// El agente de la marca los recibe y los reenvía aquí tal cual (POST /api/<marca>/wa-sync). Se guardan como leads con
// su conversación, en orden y con su fecha original, SIN avisos ni correos (no son mensajes nuevos).
import * as db from './db.js';

const claveContactos = (clientId) => `wa_contactos:${clientId}`;
const digitos = (s) => String(s || '').replace(/\D/g, '');
/** Teléfono de WhatsApp (5215512345678 / 525512345678) → misma forma que usa el panel (+525512345678). */
const tel = (s) => { let d = digitos(s); if (d.length === 13 && d.startsWith('521')) d = `52${d.slice(3)}`; return d ? `+${d}` : ''; };
const fechaSql = (ts) => { const n = Number(ts); return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString().slice(0, 19).replace('T', ' ') : null; };

/** Texto legible de un mensaje del historial (los archivos no se bajan: se anotan). */
export function textoDe(m) {
  if (!m || typeof m !== 'object') return '';
  if (m.type === 'text') return String(m.text?.body || '').trim();
  const x = m[m.type] || {};
  const nombres = { image: 'Foto', video: 'Video', audio: 'Nota de voz', document: 'Documento', sticker: 'Sticker', location: 'Ubicación', contacts: 'Contacto' };
  const etiqueta = nombres[m.type] || 'Mensaje';
  const extra = x.caption || x.filename || (m.type === 'location' ? [x.name, x.address].filter(Boolean).join(', ') : '');
  return `[${etiqueta}]${extra ? ` ${String(extra).trim()}` : ''}`;
}

/** value del webhook "history" → [{ telefono, rol, texto, fecha }] y errores (p. ej. si no compartieron el historial). */
export function leerHistorial(value) {
  const mensajes = [], errores = [];
  for (const h of value?.history || []) {
    for (const e of h.errors || []) errores.push(`${e.code || ''} ${e.title || e.message || ''}`.trim());
    for (const t of h.threads || []) {
      const cliente = digitos(t.id);
      if (!cliente) continue;
      for (const m of t.messages || []) {
        const texto = textoDe(m), fecha = fechaSql(m.timestamp);
        if (!texto || !fecha) continue;
        const delNegocio = digitos(m.from) !== cliente;
        mensajes.push({ telefono: tel(cliente), rol: delNegocio ? 'humano' : 'lead', texto: texto.slice(0, 4000), fecha });
      }
    }
  }
  return { mensajes, errores };
}

/** value del webhook "smb_app_state_sync" → [{ telefono, nombre }] (solo contactos agregados o editados). */
export function leerContactos(value) {
  return (value?.state_sync || []).filter((s) => s?.type === 'contact' && s.action !== 'remove' && s.contact)
    .map((s) => ({ telefono: tel(s.contact.phone_number), nombre: String(s.contact.full_name || s.contact.first_name || '').trim().slice(0, 80) }))
    .filter((c) => c.telefono && c.nombre);
}

function nombresGuardados(clientId) { try { return JSON.parse(db.kvGet(claveContactos(clientId)) || '{}'); } catch { return {}; } }

/** Guarda los nombres de la agenda del celular y se los pone a los leads que no tienen nombre. */
export function guardarContactos(client, contactos) {
  const mapa = nombresGuardados(client.id);
  for (const c of contactos) mapa[c.telefono] = c.nombre;
  db.kvSet(claveContactos(client.id), JSON.stringify(mapa));
  const d = db.getDb(); let n = 0;
  const poner = d.prepare("UPDATE leads SET nombre = ? WHERE client_id = ? AND telefono = ? AND (nombre IS NULL OR trim(nombre) = '')");
  d.exec('BEGIN');
  try { for (const c of contactos) n += poner.run(c.nombre, client.id, c.telefono).changes; d.exec('COMMIT'); } catch (e) { d.exec('ROLLBACK'); throw e; }
  return { contactos: contactos.length, nombres_puestos: n };
}

/**
 * Agrega mensajes viejos a la conversación de cada lead (lo crea si no existe), sin duplicar y en orden de fecha:
 * si el lead ya tenía mensajes (p. ej. de hoy), se reacomoda todo por fecha.
 */
export function importar(client, mensajes) {
  const d = db.getDb(), nombres = nombresGuardados(client.id);
  const porTel = new Map();
  for (const m of mensajes) { if (!porTel.has(m.telefono)) porTel.set(m.telefono, []); porTel.get(m.telefono).push(m); }
  let nuevos = 0, leadsNuevos = 0;
  d.exec('BEGIN');
  try {
    for (const [telefono, lista] of porTel) {
      const antes = d.prepare('SELECT id, updated_at FROM leads WHERE client_id = ? AND telefono = ?').get(client.id, telefono);
      const lead = db.upsertLead(client.id, { telefono, origen: 'whatsapp', ...(antes ? {} : { nombre: nombres[telefono] || undefined }) });
      // Copiar mensajes viejos no es actividad: el lead conserva su lugar en la lista.
      if (antes) d.prepare('UPDATE leads SET updated_at = ? WHERE id = ?').run(antes.updated_at, lead.id);
      if (!antes) leadsNuevos++;
      else if (!String(lead.nombre || '').trim() && nombres[telefono]) d.prepare('UPDATE leads SET nombre = ? WHERE id = ?').run(nombres[telefono], lead.id);
      const previos = d.prepare('SELECT * FROM lead_mensajes WHERE lead_id = ? ORDER BY id').all(lead.id);
      const ya = new Set(previos.map((p) => `${p.rol}|${p.created_at}|${p.texto}`));
      const agregar = lista.filter((m) => { const k = `${m.rol}|${m.fecha}|${m.texto}`; if (ya.has(k)) return false; ya.add(k); return true; })
        .map((m) => ({ rol: m.rol, texto: m.texto, autor: m.rol === 'humano' ? 'WhatsApp Business' : null, created_at: m.fecha }));
      if (!agregar.length) continue;
      nuevos += agregar.length;
      // Todo junto, por fecha (los de igual fecha conservan su orden: primero los que ya estaban).
      const todos = [...previos.map((p, i) => ({ ...p, _o: i })), ...agregar.map((m, i) => ({ ...m, _o: previos.length + i }))]
        .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a._o - b._o));
      d.prepare('DELETE FROM lead_mensajes WHERE lead_id = ?').run(lead.id);
      const ins = d.prepare('INSERT INTO lead_mensajes (lead_id, rol, texto, autor, created_at) VALUES (?, ?, ?, ?, ?)');
      for (const m of todos) ins.run(lead.id, m.rol, m.texto, m.autor ?? null, m.created_at);
      // La fecha del lead: la de su último mensaje (si estaba vacío, también la de creación es la del primero).
      const primero = todos[0].created_at, ultimo = todos.at(-1).created_at;
      if (!previos.length) d.prepare('UPDATE leads SET created_at = ?, updated_at = ? WHERE id = ?').run(antes ? lead.created_at : primero, ultimo, lead.id);
      else d.prepare('UPDATE leads SET updated_at = MAX(updated_at, ?) WHERE id = ?').run(ultimo, lead.id);
    }
    d.exec('COMMIT');
  } catch (e) { d.exec('ROLLBACK'); throw e; }
  return { mensajes: nuevos, leads: porTel.size, leads_nuevos: leadsNuevos };
}

/** Lo que reenvía el agente: { field, value } del webhook de WhatsApp. */
export function procesar(client, { field, value } = {}) {
  if (field === 'smb_app_state_sync') {
    const r = guardarContactos(client, leerContactos(value));
    db.logEvent({ clientId: client.id, tipo: 'whatsapp_contactos', detalle: `${r.contactos} contactos de la app (${r.nombres_puestos} nombres puestos)` });
    return r;
  }
  if (field === 'history') {
    const { mensajes, errores } = leerHistorial(value);
    const r = importar(client, mensajes);
    const progreso = (value?.history || []).map((h) => h.metadata?.progress).filter((x) => x != null).at(-1);
    db.logEvent({ clientId: client.id, tipo: 'whatsapp_historial', detalle: `${r.mensajes} mensajes de ${r.leads} chats${progreso != null ? ` (avance ${progreso}%)` : ''}${errores.length ? ` · ${errores.join('; ').slice(0, 200)}` : ''}` });
    return { ...r, errores, progreso: progreso ?? null };
  }
  return { ignorado: true };
}

/** Reacomoda la lista por la fecha real del último mensaje (para historiales copiados antes de este arreglo). */
export const reordenar = (clientId) => db.getDb().prepare(`UPDATE leads SET updated_at = (SELECT MAX(created_at) FROM lead_mensajes m WHERE m.lead_id = leads.id)
  WHERE client_id = ? AND updated_at > (SELECT MAX(created_at) FROM lead_mensajes m WHERE m.lead_id = leads.id)`).run(clientId).changes;
