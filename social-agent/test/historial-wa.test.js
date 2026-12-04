// Coexistencia: contactos e historial de la app de WhatsApp Business que reenvía el agente (/api/<marca>/wa-sync).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'hist-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123' });
const db = await import('../src/db.js');
const H = await import('../src/historialWa.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');
const perfil = { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] };
const c = db.createClient({ slug: 'casona', nombre: 'Casona', perfil, config: { plan: { servicios: { chat: true } } }, credentials: { api_key: 'llave-123' } });
const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
const sync = (field, value) => fetch(`${base}/api/casona/wa-sync`, { method: 'POST', headers: { Authorization: 'Bearer llave-123', 'Content-Type': 'application/json' }, body: JSON.stringify({ field, value }) }).then(async (r) => ({ status: r.status, j: await r.json() }));
const NEG = '525625722040';
const ts = (iso) => String(Math.floor(new Date(iso).getTime() / 1000));
const msg = (from, iso, body, extra = {}) => ({ from, id: `wamid.${Math.random()}`, timestamp: ts(iso), type: 'text', text: { body }, ...extra });

test('contactos: guarda nombres y se los pone a leads sin nombre', async () => {
  db.upsertLead(c.id, { telefono: '+525511111111', origen: 'whatsapp' });
  const r = await sync('smb_app_state_sync', { state_sync: [
    { type: 'contact', action: 'add', contact: { full_name: 'Laura Pérez', phone_number: '5215511111111' } },
    { type: 'contact', action: 'add', contact: { first_name: 'Beto', phone_number: '5215522222222' } },
    { type: 'contact', action: 'remove', contact: { full_name: 'Borrado', phone_number: '5215533333333' } },
  ] });
  assert.equal(r.status, 200); assert.equal(r.j.contactos, 2); assert.equal(r.j.nombres_puestos, 1);
  assert.equal(db.getDb().prepare('SELECT nombre FROM leads WHERE telefono = ?').get('+525511111111').nombre, 'Laura Pérez');
});

test('historial: crea leads con su chat en orden y fecha original, sin duplicar', async () => {
  // Beto ya escribió hoy (mensaje nuevo por el agente); su historial de ayer debe quedar ANTES.
  db.addLeadMessage(c.id, { telefono: '+525522222222', origen: 'whatsapp' }, { rol: 'lead', texto: 'Hola, sigo interesado' });
  const value = { history: [{ metadata: { phase: 0, chunk_order: 1, progress: 100 }, threads: [
    { id: '5215522222222', messages: [
      msg('5215522222222', '2026-12-03T17:00:00Z', '¿Tienen oficina para 3?'),
      msg(NEG, '2026-12-03T17:05:00Z', 'Sí, en Roma Norte'),
      { from: '5215522222222', id: 'wamid.x', timestamp: ts('2026-12-03T17:06:00Z'), type: 'image', image: { caption: 'así la quiero' } },
    ] },
    { id: '5215544444444', messages: [msg('5215544444444', '2026-11-20T15:00:00Z', 'Info de salas')] },
  ] }] };
  const r = await sync('history', value);
  assert.equal(r.status, 200); assert.equal(r.j.mensajes, 4); assert.equal(r.j.leads_nuevos, 1); assert.equal(r.j.progreso, 100);
  const beto = db.getDb().prepare('SELECT * FROM leads WHERE telefono = ?').get('+525522222222');
  assert.equal(beto.nombre, 'Beto', 'nombre de la agenda del celular');
  const chat = db.leadMessages(beto.id);
  assert.deepEqual(chat.map((m) => m.texto), ['¿Tienen oficina para 3?', 'Sí, en Roma Norte', '[Foto] así la quiero', 'Hola, sigo interesado']);
  assert.deepEqual(chat.map((m) => m.rol), ['lead', 'humano', 'lead', 'lead']);
  assert.equal(chat[1].autor, 'WhatsApp Business');
  assert.equal(chat[0].created_at, '2026-12-03 17:00:00');
  const nuevo = db.getDb().prepare('SELECT * FROM leads WHERE telefono = ?').get('+525544444444');
  assert.equal(nuevo.created_at, '2026-11-20 15:00:00'); assert.equal(nuevo.updated_at, '2026-11-20 15:00:00', 'queda con la fecha de su último mensaje, no hoy');
  // Meta puede repetir un trozo: no se duplica.
  assert.equal((await sync('history', value)).j.mensajes, 0);
  assert.equal(db.leadMessages(beto.id).length, 4);
});

test('historial apagado por el negocio: se reporta el error', async () => {
  const r = await sync('history', { history: [{ errors: [{ code: 2593109, title: 'History sync is turned off by the business' }] }] });
  assert.equal(r.j.mensajes, 0); assert.match(r.j.errores[0], /2593109/);
});

test('sin llave no entra', async () => {
  const r = await fetch(`${base}/api/casona/wa-sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 401);
});
