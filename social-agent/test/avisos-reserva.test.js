// Aviso del día de la reserva: una vez por reserva pagada, desde las 8:00, nunca tarde ni con datos incompletos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'avr-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0' });
const db = await import('../src/db.js');
const A = await import('../src/avisos-reserva.js');
const D = await import('../src/difusion.js');
db.openDb(':memory:');
const id = db.createClient({ slug: 'inh', nombre: 'Inhouse', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] }, config: { aviso_reserva: { activo: true } }, credentials: { airtable: { token: 't', base: 'b', tabla: 'o', datos: 'D', reservas: 'R' } } }).id;
const cl = () => db.getClient(id);
const sede = (Sede, o = {}) => ({ id: `s${Sede}`, fields: { 'Link reseña Google (sede)': 'https://g.page/x', Sede, 'Dirección': 'Calle 1', 'Link Google Maps': 'https://maps.app.goo.gl/a', 'Estacionamiento cercano': 'Lamartine 224', 'Link valet parking': 'https://maps.app.goo.gl/v', 'Formas de pago': 'Transferencia y tarjeta', 'Wi-Fi red': 'RED', 'Wi-Fi contraseña': 'clave-secreta', Manager: 'Ana López', 'Manager (nombre corto)': 'Ana', 'Email manager': 'a@b.mx', 'WhatsApp manager (interno)': '5599999999', 'Link WhatsApp manager': 'https://wa.me/525511112222', ...o } });
let R = [], sale = [], falla = null;
const res = (rid, ini, fin, o = {}) => ({ id: rid, fields: { Inicio: ini, Fin: fin, Sede: 'Del Valle', 'Teléfono': '+52 55 1234 5678', Cliente: 'Juan Cliente', Estatus: 'Pagada', ...o } });
A.hooks.leer = async ({ tabla }) => (tabla === 'R' ? R : [sede('Del Valle'), sede('Polanco', { 'Wi-Fi red': '', 'Formas de pago': 'CLABE 0121 8000 1194 3199 38' })]);
A.hooks.enviar = async (_c, p) => { if (falla) throw falla; sale.push(p); };
const rev = (t) => A.revisar(cl(), { ahora: new Date(t) }); // CDMX = UTC-6

test('sale una vez desde las 8:00 y no antes, ni tarde, ni otro día, ni sin pagar', async () => {
  R = [res('r1', '2026-12-23T16:00:00.000Z', '2026-12-23T18:30:00.000Z'), res('r2', '2026-12-23T13:00:00.000Z', '2026-12-23T15:00:00.000Z'), res('r3', '2026-12-24T16:00:00.000Z', '2026-12-24T18:00:00.000Z'), res('r4', '2026-12-23T20:00:00.000Z', '2026-12-23T21:00:00.000Z', { Estatus: 'No pagada' })];
  assert.equal(await rev('2026-12-23T10:00:00Z'), null); assert.equal((await rev('2026-12-23T13:59:00Z')).enviados, 0);
  assert.equal((await rev('2026-12-23T14:00:00Z')).enviados, 1); assert.equal((await rev('2026-12-23T14:05:00Z')).enviados, 0);
  assert.equal(sale.length, 1); assert.equal(sale[0].telefono, '525512345678');
  assert.deepEqual(sale[0].vals, ['Del Valle', '10:00', '12:30', 'RED', 'clave-secreta', 'Ana', 'https://wa.me/525511112222', 'https://maps.app.goo.gl/a']);
  assert.doesNotMatch(sale[0].texto, /clave-secreta|Juan|\{\{/); assert.equal(D.cuantasVariables(A.PLANTILLA.cuerpo), sale[0].vals.length); assert.equal(A.PLANTILLA.ejemplos.length, 8);
});
test('si falta un dato no sale; si lo completan, sí; errores se reintentan pero un corte no', async () => {
  sale = []; R = [res('r5', '2026-12-23T19:00:00.000Z', '2026-12-23T20:00:00.000Z', { 'Teléfono': '' }), res('r6', '2026-12-23T19:00:00.000Z', '2026-12-23T20:00:00.000Z', { Sede: 'Polanco' })];
  assert.equal((await rev('2026-12-23T15:00:00Z')).omitidos, 2); assert.equal(sale.length, 0);
  R = [res('r5', '2026-12-23T19:00:00.000Z', '2026-12-23T20:00:00.000Z')]; falla = new Error('Meta 500'); await rev('2026-12-23T15:05:00Z'); falla = null;
  assert.equal((await rev('2026-12-23T15:10:00Z')).enviados, 1);
  R = [res('r7', '2026-12-23T19:00:00.000Z', '2026-12-23T20:00:00.000Z')]; falla = new Error('The operation was aborted due to timeout'); await rev('2026-12-23T15:15:00Z'); falla = null;
  assert.equal((await rev('2026-12-23T15:20:00Z')).enviados, 0);
});
test('los datos de sede para el agente no llevan Wi-Fi, manager, correos ni cuentas', async () => {
  const t = await A.sincronizar(cl()); assert.equal(A.bloque(cl()), t);
  assert.match(t, /- Del Valle: Calle 1 · Maps https:\/\/maps.app.goo.gl\/a · estacionamiento: Lamartine 224 · valet .* · formas de pago: Transferencia y tarjeta/);
  assert.doesNotMatch(t, /RED|clave|Ana|b\.mx|999|CLABE|g\.page/);
});
test('si empieza a las 8:00 sale a las 7:30; una de las 10 espera a las 8:00; cancelada no sale', async () => {
  sale = []; R = [res('t1', '2026-12-24T14:00:00.000Z', '2026-12-24T16:00:00.000Z'), res('t2', '2026-12-24T16:00:00.000Z', '2026-12-24T17:00:00.000Z'), res('t3', '2026-12-24T14:00:00.000Z', '2026-12-24T15:00:00.000Z', { Estatus: 'Cancelada' })];
  assert.equal((await rev('2026-12-24T13:25:00Z')).enviados, 0); assert.equal((await rev('2026-12-24T13:30:00Z')).enviados, 1); assert.equal(sale[0].vals[1], '8:00');
  assert.equal((await rev('2026-12-24T14:00:00Z')).enviados, 1);
});
