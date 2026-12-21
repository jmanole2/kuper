// Salas de juntas: una sala por sede, cada una con su Google Calendar (de mentira aquí).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'salas-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123' });
const db = await import('../src/db.js');
const salas = await import('../src/salas.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');

// Calendario de mentira: Polanco ocupado el miércoles 16 dic 2026 de 10:00 a 12:00 (CDMX = UTC-6).
const ocupados = { 'cal-polanco': [[Date.parse('2026-12-16T16:00:00Z'), Date.parse('2026-12-16T18:00:00Z')]], 'cal-roma': [] };
const creados = [];
salas.hooks.busy = async (cal) => ocupados[cal] || [];
salas.hooks.insert = async (cal, ev) => { creados.push({ cal, ev }); ocupados[cal].push([Date.parse(ev.start.dateTime), Date.parse(ev.end.dateTime)]); return { id: `ev${creados.length}` }; };

const perfil = { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] };
const cfgSalas = { activo: true, dominios: ['https://inhousework.mx'], espacios: [
  { id: 'polanco', sede: 'Polanco', calendar_id: 'cal-polanco', capacidad: 8, precio_hora: 550, direccion: 'Lamartine 126' },
  { id: 'roma', sede: 'Roma Norte', calendar_id: 'cal-roma', capacidad: 6, precio_hora: 550 }] };
const c = db.createClient({ slug: 'inhouse', nombre: 'Inhouse Work', perfil, config: { salas: cfgSalas, plan: { servicios: { chat: true } } }, credentials: { api_key: 'llave-i' } });
const sin = db.createClient({ slug: 'sin', nombre: 'Sin salas', perfil, config: {}, credentials: { api_key: 'llave-s' } });
const LUNES = new Date('2026-12-14T15:00:00Z'); // lunes 9:00 CDMX

test('disponibilidad: respeta horario, anticipación de 24 h, el bloque completo y lo ocupado', async () => {
  const d = await salas.disponibilidad(c, { espacio: 'polanco', horas: 2, now: LUNES, dias: 3 });
  assert.equal(d.dias[0].fecha, '2026-12-15', 'el lunes no: hay 24 h de anticipación');
  assert.equal(d.dias[0].horarios[0], '2026-12-15T15:00:00.000Z', 'martes desde las 9 (24 h después)');
  assert.equal(d.dias[0].horarios.at(-1), '2026-12-15T23:00:00.000Z', 'último inicio 17:00 para terminar a las 19:00');
  const mie = d.dias.find((x) => x.fecha === '2026-12-16').horarios;
  assert.ok(!mie.includes('2026-12-16T15:00:00.000Z'), '9-11 choca con la junta de 10-12');
  assert.ok(!mie.includes('2026-12-16T17:00:00.000Z'), '11-13 choca');
  assert.ok(mie.includes('2026-12-16T14:00:00.000Z') && mie.includes('2026-12-16T18:00:00.000Z'), '8-10 y 12-14 sí');
  const dom = await salas.disponibilidad(c, { espacio: 'polanco', horas: 1, now: LUNES, desde: '2026-12-20', dias: 1 });
  assert.deepEqual(dom.dias, [], 'domingo cerrado');
  await assert.rejects(salas.disponibilidad(c, { espacio: 'coyoacan' }), /no existe/);
  assert.equal(salas.espacio(c, 'Roma Norte').id, 'roma', 'acepta el nombre de la sede');
});

test('reservar: valida capacidad y choques, y crea el evento POR CONFIRMAR', async () => {
  await assert.rejects(salas.reservar(c, { espacio: 'roma', inicio: '2026-12-16T15:00:00.000Z', horas: 1, nombre: 'Ana', personas: 9 }, { now: LUNES }), /máximo 6 personas/);
  await assert.rejects(salas.reservar(c, { espacio: 'polanco', inicio: '2026-12-16T16:00:00.000Z', horas: 1, nombre: 'Ana' }, { now: LUNES }), /se acaba de ocupar/);
  await assert.rejects(salas.reservar(c, { espacio: 'polanco', inicio: '2026-12-14T20:00:00.000Z', horas: 1, nombre: 'Ana' }, { now: LUNES }), /anticipación/);
  const r = await salas.reservar(c, { espacio: 'polanco', inicio: '2026-12-16T18:00:00.000Z', horas: 2, nombre: 'Ana Torres', personas: 5, telefono: '+525511112222', correo: 'Ana@X.mx', origen: 'web' }, { now: LUNES });
  assert.equal(r.total, 1100);
  const ev = creados.at(-1);
  assert.equal(ev.cal, 'cal-polanco');
  assert.equal(ev.ev.summary, 'POR CONFIRMAR · EXTERNO · Ana Torres · 5 pax');
  assert.match(ev.ev.description, /Total: \$1,100 \(IVA incluido\)/);
  assert.match(ev.ev.description, /Correo: ana@x\.mx/);
  assert.equal(ev.ev.end.dateTime, '2026-12-16T20:00:00.000Z');
  assert.equal(ev.ev.location, 'Lamartine 126');
  await assert.rejects(salas.reservar(c, { espacio: 'polanco', inicio: '2026-12-16T19:00:00.000Z', horas: 1, nombre: 'Otro' }, { now: LUNES }), /se acaba de ocupar/, 'no se empalma con la recién creada');
});

const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
const api = (ruta, op = {}, key = 'llave-i', slug = 'inhouse') => fetch(`${base}/api/${slug}/${ruta}`, { ...op, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(op.headers || {}) } });

test('API para los agentes: lista, horarios en texto y reservar', async () => {
  const l = await (await api('salas')).json();
  assert.deepEqual(l.salas.map((x) => x.id), ['polanco', 'roma']);
  assert.match(l.texto, /Polanco: hasta 8 personas, \$550 la hora/);
  const d = await (await api('salas/disponibilidad?sala=roma&horas=1&fecha=2027-01-05')).json();
  assert.match(d.resultado, /^Horarios libres en Roma Norte para 1 hora/);
  assert.ok(d.dias.length <= 3 && d.dias[0].horarios.length <= 6);
  const r = await api('salas/reservar', { method: 'POST', body: JSON.stringify({ sala: 'roma', inicio: d.dias[0].horarios[0], horas: 1, nombre: 'Luis', telefono: '+525533334444', personas: 3, origen: 'llamada' }) });
  const j = await r.json();
  assert.equal(r.status, 200, JSON.stringify(j));
  assert.match(j.resultado, /^Listo: la sala de Roma Norte quedó apartada/);
  const lead = db.getDb().prepare("SELECT * FROM leads WHERE client_id = ? AND telefono LIKE '%5533334444'").get(c.id);
  assert.equal(lead.origen, 'llamada');
  assert.equal((await api('salas/reservar', { method: 'POST', body: JSON.stringify({ sala: 'roma', inicio: d.dias[0].horarios[0], horas: 1, nombre: 'Otro' }) })).status, 409);
  assert.equal((await api('salas', {}, 'mala')).status, 401);
  assert.equal((await api('salas/disponibilidad?sala=x', {}, 'llave-s', 'sin')).status, 404);
  const k = await (await api('conocimiento')).json();
  assert.match(k.texto, /Salas de juntas que se pueden reservar/);
});

test('página pública: se puede poner como popup solo en su dominio, y reserva', async () => {
  const g = await fetch(`${base}/salas/inhouse?sala=polanco&horas=1&fecha=2027-01-05`);
  assert.equal(g.status, 200);
  assert.equal(g.headers.get('x-frame-options'), null);
  assert.match(g.headers.get('content-security-policy'), /frame-ancestors 'self' https:\/\/inhousework\.mx/);
  const h = await g.text();
  assert.match(h, /Reserva una sala de juntas/);
  assert.match(h, /Total: <b>\$550<\/b>/);
  const inicio = /name="inicio" value="([^"]+)"/.exec(h)[1];
  const post = (campos) => fetch(`${base}/salas/inhouse`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, body: new URLSearchParams(campos) });
  assert.equal((await post({ sala: 'polanco', horas: '1', inicio, nombre: 'Eva', telefono: '12' })).status, 400, 'teléfono inválido');
  assert.equal((await post({ sala: 'polanco', horas: '1', inicio, nombre: 'Eva', telefono: '5512345678', sitio: 'bot' })).status, 400, 'honeypot');
  const ok = await post({ sala: 'polanco', horas: '1', personas: '4', inicio, nombre: 'Eva Ruiz', telefono: '55 1234 5678', empresa: 'Acme' });
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /¡Sala apartada!/);
  assert.equal(creados.at(-1).ev.summary, 'POR CONFIRMAR · EXTERNO · Eva Ruiz · 4 pax');
  assert.match(creados.at(-1).ev.description, /WhatsApp: \+525512345678/);
  assert.equal((await fetch(`${base}/salas/sin`)).status, 404, 'sin salas activas no hay página');
  // Las demás páginas siguen sin poder ponerse dentro de otros sitios.
  assert.equal((await fetch(`${base}/entrar`)).headers.get('x-frame-options'), 'SAMEORIGIN');
});

test('ficha de la sala para WhatsApp', async () => {
  const c2 = db.updateClient(c.id, { config: { ...c.config, salas: { ...cfgSalas, espacios: [{ ...cfgSalas.espacios[1], direccion: 'Orizaba 157, Roma Norte', descripcion: 'Un espacio de concentración.', servicios: ['Café, té y agua', 'Pantalla inteligente'], nota: 'Estacionamiento no incluido.', google: '5.0', maps: 'https://maps.app.goo.gl/x', fotos: ['https://inhousework.mx/a.jpg', 'http://malo'] }, cfgSalas.espacios[0]] } } });
  const j = await (await api('salas?sala=Roma%20Norte')).json();
  assert.match(j.texto, /^\*ROMA NORTE · Sala de juntas para 6 personas\*\nMX\$550 la hora \(IVA incluido\) · ⭐ 5\.0 en Google/);
  assert.match(j.texto, /• Pantalla inteligente/);
  assert.match(j.texto, /📍 Orizaba 157, Roma Norte\nhttps:\/\/maps\.app\.goo\.gl\/x/);
  assert.deepEqual(j.fotos, ['https://inhousework.mx/a.jpg']);
  assert.equal((await api('salas?sala=coyoacan')).status, 404);
  assert.ok(c2);
});
