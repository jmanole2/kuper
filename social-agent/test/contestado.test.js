// Inhouse: "Marcar como contestado" (la conversación ya terminó) y filtros Todos / Míos / No leídos en Leads.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'cont-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123', SCHEDULER: '0' });
const db = await import('../src/db.js');
const { hashPassword } = await import('../src/crypto.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');
const c0 = db.createClient({ slug: 'inh', nombre: 'Inhouse', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] }, config: { plan: { servicios: { chat: true } } }, credentials: { api_key: 'llave-inh' } });
const ana = db.createUser({ email: 'ana@inh.mx', nombre: 'Ana', rol: 'cliente', client_id: c0.id, password_hash: hashPassword('clave-larga-123') });
const anaId = ana?.id ?? db.getDb().prepare("SELECT id FROM users WHERE email = 'ana@inh.mx'").get().id;

const lead = (tel, nombre) => db.upsertLead(c0.id, { telefono: tel, nombre, origen: 'whatsapp' });
const a = lead('+525511111111', 'Alma'), b = lead('+525522222222', 'Beto'), c = lead('+525533333333', 'Caro');
db.addLeadMessage(c0.id, { telefono: a.telefono }, { rol: 'lead', texto: 'Gracias, es todo' });
db.addLeadMessage(c0.id, { telefono: b.telefono }, { rol: 'lead', texto: 'Hola' });
db.addLeadMessage(c0.id, { telefono: c.telefono }, { rol: 'lead', texto: 'Info' });
db.addLeadMessage(c0.id, { telefono: c.telefono }, { rol: 'agente', texto: 'Claro' });
db.getDb().prepare('UPDATE leads SET asignado_id = ?, nota = ? WHERE id = ?').run(anaId, '⚠️ Te escribió: contéstale desde el panel', a.id);

const srv = createApp().listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
test.after(() => srv.close());
let cookie = '';
const entrar = async () => { if (cookie) return cookie; const r = await fetch(`${base}/entrar`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, body: new URLSearchParams({ email: 'ana@inh.mx', password: 'clave-larga-123' }) }); cookie = r.headers.get('set-cookie').split(';')[0]; return cookie; };
const get = async (u) => (await fetch(`${base}${u}`, { headers: { Cookie: await entrar() } })).text();
const post = async (u, datos, extra = {}) => fetch(`${base}${u}`, { method: 'POST', redirect: 'manual', headers: { Cookie: await entrar(), Origin: base, 'Content-Type': 'application/x-www-form-urlencoded', ...extra }, body: new URLSearchParams(datos) });

test('filtros Todos / Míos / No leídos', async () => {
  const todos = await get('/app/leads');
  assert.match(todos, />Todos</); assert.match(todos, />Míos</); assert.match(todos, />No leídos</);
  assert.match(todos, /3 contactos/);
  const mios = await get('/app/leads?ver=mios');
  assert.match(mios, /1 contactos asignados a ti/); assert.match(mios, /Alma/); assert.doesNotMatch(mios, /Beto/);
  const noLeidos = await get('/app/leads?ver=no_contestados');
  assert.match(noLeidos, /2 contactos sin contestar/); assert.doesNotMatch(noLeidos, /Caro/);
});

test('marcar como contestado: deja de salir como no contestado hasta que vuelva a escribir', async () => {
  const r = await post(`/app/leads/${a.id}/contestado`, { volver: 'lista' }, { Referer: `${base}/app/leads?ver=no_contestados` });
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/app/leads?ver=no_contestados');
  assert.equal(db.ultimosMensajes(c0.id)[a.id].rol, 'contestado');
  assert.equal(db.getLead(c0.id, a.id).nota, ''); // el aviso "contéstale" se quita
  const lista = await get('/app/leads?ver=no_contestados');
  assert.match(lista, /1 contactos sin contestar/); assert.doesNotMatch(lista, /Alma/);
  // Vuelve a escribir: otra vez sin contestar.
  db.addLeadMessage(c0.id, { telefono: a.telefono }, { rol: 'lead', texto: 'Una duda más' });
  assert.equal(db.ultimosMensajes(c0.id)[a.id].rol, 'lead');
  // Desde el chat: botón y regreso al chat.
  assert.match(await get(`/app/leads/${b.id}/chat`), /Marcar como contestado/);
  const r2 = await post(`/app/leads/${b.id}/contestado`, {});
  assert.equal(r2.headers.get('location'), `/app/leads/${b.id}/chat`);
  assert.doesNotMatch(await get(`/app/leads/${b.id}/chat`), /Marcar como contestado/);
});

test('aunque conteste el agente: sigue como no contestado hasta que escriba una persona (opción de Equipo)', async () => {
  const di = (rol, texto) => db.addLeadMessage(c0.id, { telefono: '+525566660000', origen: 'whatsapp' }, { rol, texto });
  const pend = () => db.ultimosMensajes(c0.id)[id].pendiente;
  const id = di('lead', 'Hola').id; di('agente', 'Con gusto');
  assert.equal(pend(), false); // apagada: como siempre
  assert.equal((await post('/app/equipo/ajustes', { reparto: 'no', sla_min: '15', alertas: '1', bot_pendiente: '1' })).status, 302);
  const desde = db.getClient(c0.id).config.equipo.bot_pendiente_desde;
  assert.ok(desde);
  db.getDb().prepare("UPDATE lead_mensajes SET created_at = datetime('now', '-1 day') WHERE lead_id = ?").run(id);
  assert.equal(pend(), false); // lo de antes de activarla no se llena de rojos
  di('lead', '¿Precio?'); di('agente', 'Te paso los precios');
  assert.equal(pend(), true);
  assert.match(await get('/app/leads?ver=no_contestados'), /solo contestó el agente/);
  assert.match(await get(`/app/leads/${id}/chat`), /No contestado · solo contestó el agente/);
  await post(`/app/leads/${id}/contestado`, {}); assert.equal(pend(), false);
  di('lead', 'Otra duda'); di('agente', 'Claro'); assert.equal(pend(), true);
  di('humano', 'Hola, soy Ana'); assert.equal(pend(), false);
  di('agente', '¿pudiste ver mi mensaje?'); assert.equal(pend(), false);
  await post('/app/equipo/ajustes', { reparto: 'no', sla_min: '20', bot_pendiente: '1' });
  assert.equal(db.getClient(c0.id).config.equipo.bot_pendiente_desde, desde); // guardar otra cosa no reinicia la fecha
  await post('/app/equipo/ajustes', { reparto: 'no', sla_min: '20' });
  assert.equal(db.getClient(c0.id).config.equipo.bot_pendiente_desde, undefined);
});

test('no se puede marcar un lead de otra marca', async () => {
  const otra = db.createClient({ slug: 'otra', nombre: 'Otra', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] }, config: { plan: { servicios: { chat: true } } } });
  const x = db.upsertLead(otra.id, { telefono: '+525544444444', origen: 'whatsapp' });
  const r = await post(`/app/leads/${x.id}/contestado`, {});
  assert.equal(r.status, 404);
});
