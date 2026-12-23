// Leads en celular: lista de chats con último mensaje, hora y pendientes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'lds-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0', SCHEDULER: '0' });
const db = await import('../src/db.js');
const { leadsSection, horaChat } = await import('../src/web/views.js');
db.openDb(':memory:');
const id = db.createClient({ slug: 'm', nombre: 'M', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] }, config: { plan: { servicios: { chat: true } } } }).id;
const chat = (t, nombre, ...ms) => { let l; for (const [rol, texto] of ms) l = db.addLeadMessage(id, { telefono: t, nombre }, { rol, texto }); return l.id; };
const ana = chat('5511110001', 'Ana <b>', ['lead', 'busco <script>x</script>']), beto = chat('5511110002', 'Beto', ['lead', 'hola'], ['agente', 'Con gusto']), caro = chat('5511110003', 'Caro', ['lead', 'hola'], ['humano', 'Te marco']), dani = chat('5511110004', 'Dani', ['lead', 'gracias']);
db.marcarContestado(id, dani);
const pinta = (filtros) => String(leadsSection(db.getClient(id), db.listLeads(id), {}, '/app', { filtros, ultimos: db.ultimosMensajes(id) }));
const fila = (h, l) => h.match(new RegExp(`<a href="/app/leads/${l}/chat" class="(no)?" data-b[\\s\\S]*?</a>`));

test('cada chat dice quién escribió al último y cuáles faltan de contestar', () => {
  const h = pinta({}), lista = h.slice(h.indexOf('class="ldc"'));
  assert.equal(fila(lista, ana)[1], 'no'); assert.ok(!fila(lista, ana)[0].includes('<script>')); assert.ok(fila(lista, ana)[0].includes('Ana &lt;b&gt;'));
  assert.equal(fila(lista, beto)[1], undefined); assert.match(fila(lista, beto)[0], /IA: Con gusto/); assert.match(fila(lista, caro)[0], /Equipo: Te marco/);
  assert.equal(fila(lista, dani)[1], undefined); assert.match(fila(lista, dani)[0], />gracias</);
  const n = pinta({ estado: 'no_contestados' }); assert.ok(fila(n, ana)); assert.equal(fila(n, beto), null);
});
test('sin filtros (administrador) queda la tabla de siempre', () => { const h = pinta(null); assert.ok(!h.includes('class="ldc"')); assert.match(h, /<table>/); });
test('hora de hoy, ayer, día o fecha en la zona de la marca', () => {
  const a = new Date('2026-12-23T18:00:00Z');
  assert.match(horaChat('2026-12-23 14:05:00', a), /^8:05/); assert.equal(horaChat('2026-12-23 05:30:00', a), 'Ayer'); assert.equal(horaChat('2026-12-20 18:00:00', a), 'domingo'); assert.match(horaChat('2026-11-02 18:00:00', a), /2 nov/);
});
