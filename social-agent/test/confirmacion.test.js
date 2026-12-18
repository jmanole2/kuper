// Correo de confirmación a quien se registró por teléfono (concierge de Hit Mind).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'conf-')), SECRET_KEY: 'x', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123',
  SMTP_HOST: 'smtp.x', SMTP_USER: 'u', SMTP_PASS: 'p', SMTP_FROM: 'Kuper <avisos@kuper.media>' });
const db = await import('../src/db.js');
const confirmacion = await import('../src/confirmacion.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');
const enviados = [];
confirmacion.hooks.send = async (m) => { enviados.push(m); };
const c = db.createClient({ slug: 'hitmind', nombre: 'HITMIND', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] }, config: { notificaciones: { email: 'ventas@hitmind.test' } }, credentials: { api_key: 'llave-h' } });
const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
const post = (body, key = 'llave-h') => fetch(`${base}/api/hitmind/confirmacion`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('manda el correo a nombre del cliente, una sola vez por llamada, y deja el lead', async () => {
  const body = { call_id: 'c1', para: 'Ana@Empresa.MX', nombre: 'Ana López', telefono: '+525511112222', asunto: 'Recibimos tu solicitud · Better Call HITMIND',
    mensaje: 'Hola Ana: Muchas gracias por tu interés en HITMIND.\n\nUno de nuestros consultores se pondrá en contacto contigo.', detalles: [['Interés', 'Super Bowl LXI'], ['Personas', '10 <b>']] };
  const r = await post(body);
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(enviados.length, 1);
  const m = enviados[0];
  assert.equal(m.to, 'ana@empresa.mx');
  assert.equal(m.from, '"HITMIND" <avisos@kuper.media>');
  assert.equal(m.replyTo, 'ventas@hitmind.test');
  assert.match(m.html, /Super Bowl LXI/);
  assert.match(m.html, /10 &lt;b&gt;/, 'escapa el HTML');
  assert.match(m.text, /- Nombre: Ana López/);
  assert.equal((await (await post(body)).json()).repetida, true);
  assert.equal(enviados.length, 1, 'no se repite');
  const lead = db.getDb().prepare("SELECT * FROM leads WHERE client_id = ? AND telefono LIKE '%5511112222'").get(c.id);
  assert.equal(lead.email, 'ana@empresa.mx');
});

test('valida correo y llave', async () => {
  assert.equal((await post({ para: 'no-es-correo', mensaje: 'x' })).status, 400);
  assert.equal((await post({ para: 'a@b.mx', mensaje: '' })).status, 400);
  assert.equal((await post({ para: 'a@b.mx', mensaje: 'x' }, 'mala')).status, 401);
});
