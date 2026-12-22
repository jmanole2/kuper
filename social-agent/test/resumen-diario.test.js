// Inhouse: resumen de las 8 am (qué contestó el agente y a quién rescatar) y el chat no se sube cuando contesta el agente.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'res-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123', SCHEDULER: '0' });
const db = await import('../src/db.js');
const R = await import('../src/resumen-diario.js');
const { createApp } = await import('../src/server.js');
const { hashPassword } = await import('../src/crypto.js');
db.openDb(':memory:');
const id = db.createClient({ slug: 'inh', nombre: 'Inhouse', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] }, config: { plan: { servicios: { chat: true } }, notificaciones: { email: 'ventas@inh.mx' },
  horario_equipo: { dias: [1, 2, 3, 4, 5], de: 8, a: 18 }, resumen_diario: { activo: true, celulares: ['5512345678'], plantilla: 'resumen_diario' } } }).id;
const cl = () => db.getClient(id);
const chat = (tel, nombre, ...ms) => { let l; for (const [rol, texto, t] of ms) { l = db.addLeadMessage(id, { telefono: tel, nombre }, { rol, texto }); db.getDb().prepare('UPDATE lead_mensajes SET created_at = ? WHERE id = (SELECT MAX(id) FROM lead_mensajes)').run(t); } return l.id; };
// Lunes 21-dic-2026, 8:05 en CDMX. El equipo salió el viernes 18 a las 18:00 (00:00 UTC del 19).
const lunes = new Date('2026-12-21T14:05:00Z');
const ana = chat('5511110001', 'Ana', ['lead', 'bootcamp 15 de enero', '2026-12-19 15:00:00'], ['agente', 'Claro', '2026-12-19 15:01:00']);
const beto = chat('5511110002', 'Beto <b>', ['lead', 'terraza', '2026-12-15 15:00:00'], ['agente', 'Con gusto', '2026-12-15 15:01:00']);
const caro = chat('5511110003', 'Caro', ['lead', 'oficina', '2026-12-16 15:00:00'], ['humano', 'Te marco', '2026-12-16 16:00:00']);
const dani = chat('5511110004', 'Dani', ['lead', 'info', '2026-11-01 15:00:00']);
const ema = chat('5511110005', 'Ema', ['lead', 'sala', '2026-12-20 15:00:00'], ['agente', 'Va', '2026-12-20 15:01:00'], ['humano', 'Hola', '2026-12-20 16:00:00']);
const correos = [], wa = [];
R.hooks.send = async (m) => { correos.push(m); };
R.hooks.plantilla = async (_c, p) => { wa.push(p); };
R.hooks.ia = async ({ messages }) => ({ data: { chats: [...messages[0].content.matchAll(/CHAT (\d+)/g)].map((m) => ({ id: Number(m[1]), resumen: `tema\n${m[1]}` })).concat({ id: 9999, resumen: 'inventado' }) } });

test('junta lo que contestó el agente desde el viernes y lo que nadie ha contestado', () => {
  const j = R.juntar(cl(), lunes);
  assert.equal(j.desde, '2026-12-19 00:00:00');
  assert.deepEqual(j.noche.map((l) => [l.id, l.pendiente]), [[ana, true], [ema, false]]);
  assert.deepEqual(j.rescatar.map((l) => l.id), [beto]); // Caro ya la atendieron; Dani es de hace más de 14 días
  assert.ok(caro && dani);
});

test('sale una vez a las 8, no antes ni en fin de semana; correo con links y WhatsApp en una línea', async () => {
  assert.equal(await R.revisar(cl(), { ahora: new Date('2026-12-21T13:55:00Z') }), null); // 7:55
  assert.equal(await R.revisar(cl(), { ahora: new Date('2026-12-20T14:05:00Z') }), null); // domingo
  const r = await R.revisar(cl(), { ahora: lunes });
  assert.deepEqual([r.correo, r.whatsapp, r.errores], [true, 1, []]);
  assert.equal(await R.revisar(cl(), { ahora: new Date('2026-12-21T14:10:00Z') }), null);
  assert.equal(correos.length, 1);
  assert.equal(correos[0].to, 'ventas@inh.mx'); assert.match(correos[0].subject, /2 por contestar/);
  assert.match(correos[0].html, new RegExp(`/app/leads/${ana}/chat"[^>]*>Ana</a>: tema ${ana}`)); assert.match(correos[0].html, /contestó 2 chats/);
  assert.match(correos[0].html, /Beto &lt;b&gt;/); assert.doesNotMatch(correos[0].html, /inventado|Caro|Dani/);
  assert.equal(wa[0].telefono, '525512345678'); assert.equal(wa[0].vals.length, 4);
  assert.ok(wa[0].vals.every((v) => v && !/[\n\t]| {4}/.test(v))); assert.match(wa[0].vals[2], /Ana: tema .* • Beto/);
});

test('si falla la IA sale con lo último que escribió; si falla el correo se reintenta hasta 3 veces', async () => {
  const ia = R.hooks.ia, send = R.hooks.send; R.hooks.ia = async () => { throw new Error('sin IA'); };
  assert.match((await R.armar(cl(), lunes)).noche[0].resumen, /bootcamp/); R.hooks.ia = ia;
  db.updateClient(id, { config: { ...cl().config, resumen_diario: { activo: true } } });
  let n = 0; R.hooks.send = async () => { n++; throw new Error('454'); };
  for (let i = 0; i < 5; i++) await R.revisar(cl(), { ahora: new Date(Date.parse('2026-12-22T14:00:00Z') + i * 300000) });
  assert.equal(n, 3); R.hooks.send = send;
});

test('el chat no se sube cuando contesta el agente (opción de Equipo)', () => {
  const orden = () => db.listLeads(id).map((l) => l.nombre);
  db.getDb().prepare("UPDATE leads SET updated_at = datetime('now', '+1 hour') WHERE id = ?").run(beto); // el agente acaba de tocarlo
  assert.equal(orden()[0], 'Beto <b>');
  db.updateClient(id, { config: { ...cl().config, equipo: { bot_pendiente_desde: '2026-12-01 00:00:00' } } });
  assert.deepEqual(orden(), ['Ema', 'Ana', 'Caro', 'Beto <b>', 'Dani']);
  db.addLeadMessage(id, { telefono: '5511110002' }, { rol: 'agente', texto: 'sigo aquí' }); assert.equal(orden()[3], 'Beto <b>');
  db.addLeadMessage(id, { telefono: '5511110002' }, { rol: 'lead', texto: 'gracias' }); assert.equal(orden()[0], 'Beto <b>');
});

test('página y ajustes en Equipo', async () => {
  db.createUser({ email: 'a@inh.mx', nombre: 'A', rol: 'cliente', client_id: id, password_hash: hashPassword('clave-larga-123') });
  const s = createApp().listen(0), b = `http://127.0.0.1:${s.address().port}`;
  try {
    const H = { Origin: b, 'Content-Type': 'application/x-www-form-urlencoded' }, post = (u, d) => fetch(b + u, { method: 'POST', redirect: 'manual', headers: H, body: new URLSearchParams(d) });
    H.Cookie = (await post('/entrar', { email: 'a@inh.mx', password: 'clave-larga-123' })).headers.get('set-cookie').split(';')[0];
    assert.equal((await post('/app/equipo/resumen/ajustes', { activo: '1', hora: '8', celulares: '55 1234 5678, 5587654321', plantilla: 'Resumen_Diario' })).status, 302);
    assert.deepEqual(R.ajustes(cl()).celulares, ['525512345678', '525587654321']);
    assert.match(await (await fetch(`${b}/app/equipo`, { headers: H })).text(), /Resumen de la mañana/);
    const antes = correos.length; assert.match(await (await post('/app/equipo/resumen', { accion: 'enviar' })).text(), /Enviado: correo/); assert.equal(correos.length, antes + 1);
    assert.match(await (await fetch(`${b}/app/equipo/resumen`, { headers: H })).text(), /Leads por rescatar hoy/);
  } finally { s.close(); }
});
