// Horarios de Zero Latency (deploy/zerolatency/zl.js) con respuestas de ejemplo de su página, sin red.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zl-'));
fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
fs.writeFileSync(path.join(dir, 'config.js'), "export const cfg = { timezone: 'America/Mexico_City' };");
fs.writeFileSync(path.join(dir, 'time.js'), "export const now = () => Date.now(); export function tzParts(ms, tz) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(ms).map((x) => [x.type, x.value])); return { y: +p.year, m: +p.month, d: +p.day, H: +p.hour, M: +p.minute }; }");
fs.copyFileSync(new URL('../deploy/zerolatency/zl.js', import.meta.url), path.join(dir, 'zl.js'));
const { horariosZL, setZlFetch } = await import(pathToFileURL(path.join(dir, 'zl.js')));

const T = Date.parse('2027-01-05T14:05:00-06:00'); // martes
const ses = (n, h, { lugares = 8, precio = 710, min = 30, alias = '', ...x } = {}) => ({ startTime: `2027-01-05T${h}:00Z`, duration: min, remainingSlots: lugares, isPrivate: false, isHidden: false, priceTierTypeId: 2, ...x,
  package: { alias: alias || n, languageData: [{ locale: 'es-MX', name: n }], packageTierPrices: [{ priceTierType: { priceTierTypeId: 1 }, price: { total: 790 } }, { priceTierType: { priceTierTypeId: 2 }, price: { total: precio } }] } });
let pedidas = [];
const pon = (lista, ok = true) => { pedidas = []; setZlFetch(async (u) => { pedidas.push(u); return { ok, status: ok ? 200 : 500, json: async () => lista }; }); };
const DIA = [ses('Far Cry VR', '12:00'), ses('Far Cry VR', '15:00', { lugares: 3 }), ses('Far Cry VR', '18:00'), ses('Far Cry VR', '20:00'), ses('Jumanji: The Lost Levels', '16:00', { precio: 945 }), ses('Outbreak', '17:00'), ses('Outbreak 2 Mall Mayhem', '19:00'),
  ses('Explorer Experience', '17:30'), ses('Pack Halloween n.º 1', '17:00', { alias: 'Halloween package #1' }), ses('Singularity', '17:00', { isPrivate: true })];

test('solo ofrece horas que faltan y donde caben todos, con el precio de ese día', async () => {
  pon(DIA);
  const r = await horariosZL({ fecha: '2027-01-05', personas: 4, experiencia: 'far cry' }, T);
  assert.equal(r.opciones.length, 1);
  assert.deepEqual([r.opciones[0].primer_horario, r.opciones[0].ultimo_horario, r.opciones[0].precio_por_persona], ['18:00', '20:00', 710]);
  const c = await horariosZL({ fecha: '2027-01-05', personas: 2, experiencia: 'Far Cry VR', hora: '15:10' }, T);
  assert.ok(c.opciones[0].mas_cercanos.includes('15:00'));
  assert.equal(pedidas.length, 1, 'la segunda consulta sale de la memoria');
});
test('sin juego da la lista del día, sin privados ni Halloween, y los paquetes por tiempo se entienden', async () => {
  pon(DIA);
  const j = (await horariosZL({ fecha: '2027-01-05', personas: 2 }, T)).opciones.map((x) => x.juego);
  assert.deepEqual(j.filter((x) => /Halloween|Singularity|Explorer/.test(x)), []);
  assert.ok(j.some((x) => /^30 minutos/.test(x)));
  assert.equal((await horariosZL({ fecha: '2027-01-05', personas: 2, experiencia: '30 minutos' }, T)).opciones.length, 1);
  assert.equal((await horariosZL({ fecha: '2027-01-05', personas: 2, experiencia: 'Outbreak' }, T)).opciones[0].juego, 'Outbreak');
});
test('lunes, más de 8, fecha pasada, día sin publicar y falla: nunca inventa', async () => {
  pon([]);
  assert.equal((await horariosZL({ fecha: '2027-01-11', personas: 2 }, T)).abierto, false);
  assert.match((await horariosZL({ fecha: '2027-01-05', personas: 12 }, T)).nota, /escalar_humano/);
  assert.equal((await horariosZL({ fecha: '2027-01-04', personas: 2 }, T)).error, 'fecha_pasada');
  assert.equal((await horariosZL({ fecha: '2027-02-31', personas: 2 }, T)).error, 'fecha_invalida');
  assert.equal(pedidas.length, 0);
  assert.match((await horariosZL({ fecha: '2027-01-06', personas: 2 }, T)).nota, /NO digas que está lleno ni cerrado/);
  pon({}, false);
  assert.equal((await horariosZL({ fecha: '2027-01-07', personas: 2 }, T)).error, 'sin_consulta');
});
test('config y preguntas de control son válidas', () => {
  const de = (f) => JSON.parse(fs.readFileSync(new URL(`../deploy/zerolatency/${f}`, import.meta.url), 'utf8'));
  assert.ok(de('pruebas.json').length <= 20 && de('pruebas.json').every((x) => x.pregunta && x.debe));
  assert.ok(!de('config.json').herramientas_apagadas.includes('horarios_zero_latency'));
});
