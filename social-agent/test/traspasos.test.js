import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'tras-')), SECRET_KEY: 'x', LOG_EVENTOS: '0', SMTP_HOST: 'smtp.test', SMTP_USER: 'u', SMTP_PASS: 'p', TZ_NAME: 'America/Mexico_City' });
const db = await import('../src/db.js');
const tr = await import('../src/traspasos.js');
const avisos = await import('../src/avisos-agente.js');
const { hashPassword } = await import('../src/crypto.js');
db.openDb(':memory:');

const c = db.createClient({ slug: 'tr', nombre: 'Oficinas SA', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] },
  config: { plan: { servicios: { chat: true } }, notificaciones: { email: 'ventas@tr.mx' }, horario_equipo: { dias: [1, 2, 3, 4, 5], de: 9, a: 18 },
    equipo: { traspasos: { activo: true, cada_min: 30, plantilla: 'aviso_traspaso', celular: '5599990000' } } },
  credentials: { api_key: 'llave-tr' } });
const ana = db.createUser({ email: 'ana@tr.mx', nombre: 'Ana López', rol: 'cliente', client_id: c.id, password_hash: hashPassword('x') });
const cl = () => db.getClient(c.id);
const correos = [], wa = [];
tr.hooks.send = async (m) => { correos.push(m); };
tr.hooks.plantilla = async (client, x) => { wa.push(x); };
avisos.hooks.send = async () => {};
const ins = (leadId, rol, texto, t) => db.getDb().prepare('INSERT INTO lead_mensajes (lead_id, rol, texto, created_at) VALUES (?, ?, ?, ?)').run(leadId, rol, texto, t);
const nuevoLead = (tel, nombre) => { const l = db.upsertLead(c.id, { telefono: tel, nombre, origen: 'whatsapp' }); db.getDb().prepare('UPDATE leads SET asignado_id = ? WHERE id = ?').run(ana.id, l.id); return db.getLead(c.id, l.id); };
// martes 22 dic 2026, 10:00 en CDMX (16:00 UTC)
const MARTES = new Date('2026-12-22T16:00:00Z');
const mas = (t, min) => new Date(t.getTime() + min * 60000);

test('al abrir un traspaso en horario se avisa por WhatsApp al celular del asesor, con su nombre y el link del chat', async () => {
  tr.setCelular(cl(), ana.id, '55 1234 5678');
  const l = nuevoLead('5511110000', 'Gregorio');
  const t = await tr.abrir(cl(), l, 'Pide cotización de terraza', { ahora: MARTES });
  assert.ok(t.id);
  assert.equal(wa.length, 1);
  assert.equal(wa[0].telefono, '525512345678');
  assert.equal(wa[0].plantilla, 'aviso_traspaso');
  assert.deepEqual(wa[0].vals.slice(0, 2), ['Ana', 'Gregorio']);
  assert.match(wa[0].vals[2], new RegExp(`/app/leads/${l.id}/chat$`));
  // un segundo aviso del agente no abre otro traspaso
  const t2 = await tr.abrir(cl(), l, 'Sigue esperando', { ahora: mas(MARTES, 5) });
  assert.equal(t2.id, t.id);
  assert.equal(tr.abiertos(c.id).length, 1);
});

test('se recuerda cada 30 min en horario, agrupado por asesor, hasta que alguien del equipo contesta', async () => {
  wa.length = 0; correos.length = 0;
  assert.equal((await tr.revisar(cl(), { ahora: mas(MARTES, 20) })).recordados, 0);
  const l2 = nuevoLead('5522220000', 'Adriana');
  await tr.abrir(cl(), l2, 'Terraza Parque Hundido', { ahora: mas(MARTES, 1) });
  wa.length = 0;
  const r = await tr.revisar(cl(), { ahora: mas(MARTES, 31) });
  assert.equal(r.recordados, 2);
  assert.equal(wa.length, 1, 'un solo WhatsApp con los dos pendientes');
  assert.equal(wa[0].vals[1], 'Gregorio y 1 más');
  assert.match(wa[0].vals[2], /\/app\/equipo$/);
  assert.equal(correos.length, 1);
  assert.match(correos[0].subject, /2 clientes siguen esperando/);
  assert.match(correos[0].to, /ana@tr\.mx/); assert.match(correos[0].to, /ventas@tr\.mx/);
  assert.equal((await tr.revisar(cl(), { ahora: mas(MARTES, 45) })).recordados, 0, 'no antes de otros 30 min');
  // Ana le contesta a Gregorio desde el panel: ese traspaso se cierra solo
  const greg = db.getDb().prepare("SELECT id FROM leads WHERE nombre = 'Gregorio'").get();
  ins(greg.id, 'humano', 'Hola Gregorio, te comparto la cotización', '2026-12-22 16:50:00');
  wa.length = 0;
  const r2 = await tr.revisar(cl(), { ahora: mas(MARTES, 62) });
  assert.equal(r2.recordados, 1);
  assert.equal(wa[0].vals[1], 'Adriana');
  assert.equal(tr.abierto(c.id, greg.id), null);
  assert.equal(db.getDb().prepare('SELECT cierre FROM traspasos WHERE lead_id = ?').get(greg.id).cierre, 'contestado');
});

test('fuera de horario no se avisa; el recordatorio sale cuando abre el equipo', async () => {
  const sab = new Date('2026-12-26T18:00:00Z'); // sábado 12:00 CDMX
  wa.length = 0;
  const l = nuevoLead('5533330000', 'Den');
  await tr.abrir(cl(), l, 'Casa 4 días', { ahora: sab });
  assert.equal(wa.length, 0, 'sábado: sin WhatsApp');
  assert.equal((await tr.revisar(cl(), { ahora: mas(sab, 120) })).recordados, 0);
  const lunes = new Date('2026-12-28T15:05:00Z'); // lunes 9:05 CDMX
  const r = await tr.revisar(cl(), { ahora: lunes });
  assert.ok(r.recordados >= 1);
  assert.ok(wa.some((x) => /Den/.test(x.vals[1])));
});

test('"Ya lo atendí", lead cerrado y más de 3 días cierran el traspaso', async () => {
  const den = db.getDb().prepare("SELECT id FROM leads WHERE nombre = 'Den'").get();
  assert.equal(tr.cerrar(c.id, den.id), 1);
  assert.equal(tr.abierto(c.id, den.id), null);
  const adri = db.getDb().prepare("SELECT id FROM leads WHERE nombre = 'Adriana'").get();
  db.getDb().prepare("UPDATE leads SET resultado = 'vendido' WHERE id = ?").run(adri.id);
  await tr.revisar(cl(), { ahora: new Date('2026-12-28T16:00:00Z') });
  assert.equal(tr.abierto(c.id, adri.id), null);
  const l = nuevoLead('5544440000', 'Andy');
  await tr.abrir(cl(), l, 'Podcast', { ahora: MARTES });
  await tr.revisar(cl(), { ahora: new Date('2026-12-28T16:00:00Z') });
  assert.equal(db.getDb().prepare('SELECT cierre FROM traspasos WHERE lead_id = ? ORDER BY id DESC').get(l.id).cierre, 'vencido');
});

test('el aviso del agente abre el traspaso; sin asesor ni celular propio se usa el celular general', async () => {
  wa.length = 0;
  const sinAsesor = db.createClient({ slug: 'tr2', nombre: 'Otra', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] },
    config: { plan: { servicios: { chat: true } }, horario_equipo: { dias: [0, 1, 2, 3, 4, 5, 6], de: 0, a: 24 }, equipo: { traspasos: { activo: true, plantilla: 'aviso_traspaso', celular: '5599990000' } } }, credentials: { api_key: 'llave-tr2' } });
  const r = await avisos.recibir(db.getClient(sinAsesor.id), { titulo: 'Pide hablar con alguien', telefono: '5566660000', nombre: 'Less' }, { delAgente: true });
  await new Promise((ok) => setTimeout(ok, 20));
  assert.ok(tr.abierto(sinAsesor.id, r.lead_id));
  assert.equal(wa.at(-1).telefono, '525599990000');
  assert.equal(wa.at(-1).vals[0], 'equipo');
});

test('desactivado no abre ni recuerda; guardar limpia los campos', async () => {
  const off = { ...cl(), config: { ...cl().config, equipo: { traspasos: { activo: false } } } };
  assert.equal(await tr.abrir(off, nuevoLead('5577770000', 'X'), 'x', { ahora: MARTES }), null);
  assert.deepEqual(tr.guardar(cl(), { traspasos_activo: '1', traspasos_cada_min: '2', traspasos_plantilla: 'Aviso Traspaso!', traspasos_celular: '(55) 1111-2222' }),
    { activo: true, cada_min: 5, plantilla: 'avisotraspaso', idioma: 'es_MX', celular: '525511112222' });
});

test('registros, reservas, pedidos y avisos internos no abren traspaso; si nadie lo activó, tampoco', async () => {
  const marca = db.getDb().prepare("SELECT id FROM clients WHERE slug = 'tr2'").get();
  const manda = async (body, op = { delAgente: true }) => { const r = await avisos.recibir(db.getClient(marca.id), body, op); await new Promise((ok) => setTimeout(ok, 10)); return tr.abierto(marca.id, r.lead_id); };
  let n = 5580000000;
  for (const titulo of ['Nuevo registro · Better Call HITMIND', 'Pedido nuevo #12 · $300', 'Sala Polanco por confirmar: mandar link de pago', 'Llamada: agendó una cita'])
    assert.equal(await manda({ titulo, telefono: String(n++) }), null, titulo);
  assert.equal(await manda({ titulo: 'Nueva demo gratis: X', origen: 'web', telefono: String(n++) }), null);
  assert.equal(await manda({ titulo: 'Aviso del agente', texto: 'Llamada agendada: Ana · Oficina', telefono: String(n++) }), null);
  assert.equal(await manda({ titulo: 'Aviso interno', telefono: String(n++) }, {}), null);
  assert.ok(await manda({ titulo: 'ESCALAMIENTO (el agente no pudo responder)', telefono: String(n++) }));
  assert.equal(tr.ajustes({ config: {} }).activo, false);
});

test('cliente en la puerta fuera de horario: el WhatsApp sale de inmediato', async () => {
  wa.length = 0;
  await tr.abrir(cl(), nuevoLead('5588880000', 'Grupo'), 'Cliente en la puerta', { ahora: new Date('2026-12-26T16:21:00Z'), urgente: true });
  assert.equal(wa.length, 1);
});

test('mensaje en horario del equipo: se recuerda, y lo cierra también la respuesta del agente; un pase real sí necesita a una persona', async () => {
  const espera = 'Te escribió: contéstale desde el panel', lead = nuevoLead('5599991111', 'Yaja');
  assert.ok(tr.esTraspaso({ titulo: espera }) && tr.esTraspaso({ titulo: 'Nuevo lead: contéstale desde el panel' }));
  wa.length = 0;
  const t1 = await tr.abrir(cl(), lead, espera);
  assert.equal(wa.length, 0); // sin plantilla de cobro por cada mensaje
  db.addLeadMessage(cl().id, { telefono: '5599991111' }, { rol: 'agente', texto: 'Hola, te ayudo' });
  await tr.revisar(cl());
  assert.equal(tr.abierto(cl().id, lead.id), null);
  const t2 = await tr.abrir(cl(), lead, espera);
  assert.notEqual(t1.id, t2.id);
  await tr.abrir(cl(), lead, 'Cliente en la puerta: atiéndelo ya', { urgente: true });
  assert.equal(wa.length, 1);
  await tr.abrir(cl(), lead, espera);
  assert.match(tr.abierto(cl().id, lead.id).titulo, /puerta/);
  db.addLeadMessage(cl().id, { telefono: '5599991111' }, { rol: 'agente', texto: 'Ya avisé' });
  await tr.revisar(cl());
  assert.ok(tr.abierto(cl().id, lead.id));
});

test('audio o video: se recuerda cada 5 min; "¿eres una IA?" se cierra cuando contesta el agente, sin cerrar un pase que ya estaba', async () => {
  for (const t of tr.abiertos(c.id)) tr.cerrar(c.id, t.lead_id);
  const a = nuevoLead('5533330001', 'Audio');
  await tr.abrir(cl(), a, 'Mandó un audio: contéstale tú', { ahora: MARTES });
  assert.equal((await tr.revisar(cl(), { ahora: mas(MARTES, 4) })).recordados, 0);
  for (const m of [5, 10, 15]) assert.equal((await tr.revisar(cl(), { ahora: mas(MARTES, m) })).recordados, 1);
  ins(a.id, 'agente', 'Gracias, ya lo recibí', '2026-12-22 16:16:00');
  assert.equal((await tr.revisar(cl(), { ahora: mas(MARTES, 20) })).recordados, 1, 'lo que escribe el agente no cuenta');
  ins(a.id, 'humano', 'Hola', '2026-12-22 16:21:00');
  await tr.revisar(cl(), { ahora: mas(MARTES, 25) }); assert.equal(tr.abierto(c.id, a.id), null);
  const b = nuevoLead('5533330002', 'Pregunta'), P = 'Pregunta si habla con una IA: toma tú la conversación';
  wa.length = 0; await tr.abrir(cl(), b, P, { ahora: MARTES }); assert.equal(wa.length, 1);
  ins(b.id, 'agente', 'Hablas con el asistente virtual', '2026-12-22 16:06:00');
  await tr.revisar(cl(), { ahora: mas(MARTES, 7) }); assert.equal(tr.abierto(c.id, b.id), null);
  const e = nuevoLead('5533330003', 'Pase'); await tr.abrir(cl(), e, 'Pide cotización', { ahora: MARTES }); await tr.abrir(cl(), e, P, { ahora: mas(MARTES, 1) });
  ins(e.id, 'agente', 'Hablas con el asistente virtual', '2026-12-22 16:06:00');
  await tr.revisar(cl(), { ahora: mas(MARTES, 7) }); assert.equal(tr.abierto(c.id, e.id).titulo, 'Pide cotización');
});
