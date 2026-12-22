import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'push-')), SECRET_KEY: 'x', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123' });
const db = await import('../src/db.js');
const push = await import('../src/push.js');
const { hashPassword } = await import('../src/crypto.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');
const c = db.createClient({ slug: 'p', nombre: 'P', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] }, config: { plan: { servicios: { chat: true } } }, credentials: { api_key: 'llave-p' } });
const ana = db.createUser({ email: 'ana@p.mx', nombre: 'Ana', rol: 'cliente', client_id: c.id, password_hash: hashPassword('ClaveAna2030') });
const beto = db.createUser({ email: 'beto@p.mx', nombre: 'Beto', rol: 'cliente', client_id: c.id, password_hash: hashPassword('x') });
const enviadas = [];
push.hooks.enviar = async (sub, carga) => { enviadas.push({ ep: sub.endpoint, ...JSON.parse(carga) }); if (sub.endpoint.includes('muerto')) { const e = new Error('gone'); e.statusCode = 410; throw e; } };
const sub = (n) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: 'BKey', auth: 'auth' } });

test('la app instalable: manifiesto, íconos y service worker', async () => {
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const m = await (await fetch(`${base}/manifest.webmanifest`)).json();
    assert.equal(m.start_url, '/app'); assert.equal(m.display, 'standalone');
    assert.equal((await fetch(`${base}/app-icono-512.png`)).status, 200);
    assert.match(await (await fetch(`${base}/sw.js`)).text(), /showNotification/);
    assert.match(await (await fetch(`${base}/entrar`)).text(), /rel="manifest"/);
    // suscribirse desde Mi cuenta
    const login = await fetch(`${base}/entrar`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, body: new URLSearchParams({ email: 'ana@p.mx', password: 'ClaveAna2030' }) });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.match((await (await fetch(`${base}/app/push/llave`, { headers: { Cookie: cookie } })).json()).llave, /^[\w-]{80,}$/);
    const r = await fetch(`${base}/app/push/suscribir`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify(sub('ana1')) });
    assert.equal(r.status, 200);
    assert.equal(push.cuantas(ana.id), 1);
    assert.match(await (await fetch(`${base}/app/cuenta`, { headers: { Cookie: cookie } })).text(), /Activar avisos/);
    // un lead nuevo por la API avisa a la marca
    await fetch(`${base}/api/p/leads`, { method: 'POST', headers: { Authorization: 'Bearer llave-p', 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: 'Laura', telefono: '5512345678', nota: 'quiere precio' }) });
    await new Promise((ok) => setTimeout(ok, 30));
    assert.ok(enviadas.some((x) => x.titulo === 'Nuevo lead: Laura' && /\/app\/leads\/\d+\/chat/.test(x.url)));
  } finally { server.close(); }
});

test('con asesor solo a él; sin asesor a todo el equipo; quita dispositivos que ya no existen', async () => {
  push.suscribir(beto, c.id, sub('beto1'));
  push.suscribir(beto, c.id, sub('muerto'));
  enviadas.length = 0;
  await push.avisar(db.getClient(c.id), { titulo: 'x', lead: { id: 9, asignado_id: ana.id } });
  assert.deepEqual(enviadas.map((x) => x.ep.split('/').pop()), ['ana1']);
  enviadas.length = 0;
  await push.avisar(db.getClient(c.id), { titulo: 'y' });
  assert.equal(enviadas.length, 3);
  assert.equal(push.cuantas(beto.id), 1); // el muerto se borró
  assert.throws(() => push.suscribir(ana, c.id, { endpoint: 'http://inseguro', keys: {} }), /no válida/);
});

test('panel abierto: cada quien ve sus avisos una vez; en horario del equipo avisa cada mensaje', async () => {
  const lead = db.upsertLead(c.id, { telefono: '5577770000', nombre: 'Rosa' });
  const { ultimo } = push.nuevos(c.id, ana.id);
  assert.deepEqual(push.nuevos(c.id, ana.id).avisos, []); // al abrir no repite los viejos
  await push.avisar(db.getClient(c.id), { titulo: 'De Ana', urgente: true, lead: { id: lead.id, asignado_id: ana.id } });
  await push.avisar(db.getClient(c.id), { titulo: 'De todos' });
  assert.deepEqual(push.nuevos(c.id, ana.id, ultimo).avisos.map((a) => [a.titulo, a.urgente]), [['De Ana', true], ['De todos', false]]);
  assert.deepEqual(push.nuevos(c.id, beto.id, ultimo).avisos.map((a) => a.titulo), ['De todos']);
  assert.equal(push.nuevos(c.id, ana.id, ultimo + 2).avisos.length, 0);
  const server = createApp().listen(0); const base = `http://127.0.0.1:${server.address().port}`;
  const escribe = async (quien) => { const antes = push.nuevos(c.id, null).ultimo;
    const r = await fetch(`${base}/api/p/mensajes`, { method: 'POST', headers: { Authorization: 'Bearer llave-p', 'Content-Type': 'application/json' }, body: JSON.stringify({ ...quien, rol: 'lead', texto: 'hola' }) });
    assert.equal(r.status, 200); return push.nuevos(c.id, null, antes).avisos.map((a) => a.titulo); };
  try {
    assert.deepEqual(await escribe({ telefono: '5577770000' }), []); // contesta la IA
    db.updateClient(c.id, { config: { ...db.getClient(c.id).config, ia_modo: 'fuera_de_horario', horario_equipo: { dias: [0, 1, 2, 3, 4, 5, 6], de: 0, a: 24 } } });
    assert.deepEqual(await escribe({ telefono: '5577770000' }), ['Rosa te escribió']);
    const antes = push.nuevos(c.id, null).ultimo; // el aviso del agente por el mismo mensaje no vuelve a sonar
    await fetch(`${base}/api/p/avisos`, { method: 'POST', headers: { Authorization: 'Bearer llave-p', 'Content-Type': 'application/json' }, body: JSON.stringify({ telefono: '5577770000', titulo: 'Te escribió: contéstale desde el panel' }) });
    assert.equal(push.nuevos(c.id, null, antes).avisos.length, 0);
    assert.equal((await escribe({ usuario: 'ig_123', origen: 'instagram' })).length, 1);
    const nadie = await fetch(`${base}/app/avisos/nuevos`, { redirect: 'manual' }); assert.equal(nadie.status, 302);
  } finally { server.close(); }
});

test('cliente en la puerta: les suena a todos aunque el lead tenga asesor', async () => {
  const lead = db.upsertLead(c.id, { telefono: '5577771111', nombre: 'Leo' });
  db.getDb().prepare('UPDATE leads SET asignado_id = ? WHERE id = ?').run(ana.id, lead.id);
  const { recibir } = await import('../src/avisos-agente.js');
  const antes = push.nuevos(c.id, null).ultimo;
  await recibir(db.getClient(c.id), { titulo: 'Pide hablar con alguien', telefono: '5577771111' }, { delAgente: true });
  await recibir(db.getClient(c.id), { titulo: 'Cliente en la puerta: atiéndelo ya', telefono: '5577771111', urgente: true }, { delAgente: true });
  assert.equal(push.nuevos(c.id, beto.id, antes).avisos.length, 1);
  assert.equal(push.nuevos(c.id, ana.id, antes).avisos.length, 2);
});
