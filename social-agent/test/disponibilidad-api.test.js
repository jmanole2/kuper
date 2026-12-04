// /api/<marca>/disponibilidad atiende dos consultas del agente: ?dias= (horarios del calendario) y sin ?dias=
// (qué oficinas hay libres en su Airtable). La del calendario no debe tragarse la del Airtable.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'disp-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123' });
const db = await import('../src/db.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');
const perfil = { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] };
db.createClient({ slug: 'oficinas', nombre: 'Oficinas', perfil, config: { plan: { servicios: { chat: true } } }, credentials: { api_key: 'llave-123' } });

const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
const api = (q) => fetch(`${base}/api/oficinas/disponibilidad${q}`, { headers: { Authorization: 'Bearer llave-123' } });

test('sin ?dias= contesta el Airtable (aunque no haya calendario)', async () => {
  const r = await api('?sede=Roma&personas=5');
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.conectado, false);
  assert.match(j.resultado, /No hay un sistema de disponibilidad conectado/);
  assert.equal((await api('')).status, 200);
});

test('con ?dias= sigue siendo el calendario', async () => {
  const r = await api('?dias=7');
  const j = await r.json();
  assert.ok('horarios' in j || 'error' in j, 'responde la ruta del calendario');
  assert.ok(!('conectado' in j));
});

test('la pregunta de cierre es de una sola vez, no en cada mensaje', async () => {
  const { bloqueCierre } = await import('../src/embudo.js');
  assert.equal(bloqueCierre({ config: {} }), '');
  const t = bloqueCierre({ config: { cierre_pregunta: { activo: true } } });
  assert.match(t, /UNA vez en toda la conversación/);
  assert.match(t, /nunca en mensajes seguidos/);
});
