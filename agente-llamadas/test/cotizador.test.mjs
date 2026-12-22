// node --test agente-llamadas/test/cotizador.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { almacen, calcular, mesas, pdf } from '../cotizador.mjs';
import { tokenFunciones } from '../funciones.mjs';

const demo = JSON.parse(readFileSync(new URL('../demos/toyuri.json', import.meta.url), 'utf8'));
const T = Date.parse('2026-12-22T18:00:00Z'), c = (a) => calcular(demo, { nombre: 'Laura', ...a }, T);

test('totales de la lista de precios, por rango y con niños', () => {
  for (const [n, t, g, v] of [[120, 800, 890, 1050], [149, 800, 890, 1050], [150, 750, 830, 1005], [199, 750, 830, 1005], [200, 700, 785, 970], [210, 700, 785, 970]])
    assert.deepEqual(c({ adultos: n }).opciones.map((o) => o.total), [t * n, g * n, v * n]);
  assert.equal(c({ adultos: 145, ninos: 10, paquete: 'gold' }).elegido.total, 145 * 890 + 4100);
  assert.deepEqual([120, 135, 138].map(mesas), [12, 13, 14]); // los ejemplos de sus condiciones
});
test('avisa cuando invitar a más personas cuesta menos, y solo entonces', () => {
  assert.deepEqual(c({ adultos: 145, paquete: 'gold' }).ahorro, { personas: 150, total: 124500, menos: 4550 });
  assert.equal(c({ adultos: 120, paquete: 'gold' }).ahorro, null);
  assert.equal(c({ adultos: 205, paquete: 'gold' }).ahorro, null);
  assert.equal(c({ adultos: 199, ninos: 11, paquete: 'toyuri' }).ahorro, null); // ya no caben
});
test('no inventa precio fuera de rango, sin nombre o con fecha pasada', () => {
  assert.match(c({ adultos: 80 }).error, /No des precio/); assert.match(c({ adultos: 205, ninos: 10 }).error, /No des precio/);
  assert.match(calcular(demo, { adultos: 150 }, T).error, /nombre/); assert.match(c({}).error, /adultos/);
  assert.match(c({ adultos: 150, fecha: '2026-05-15' }).error, /ya pasó/);
  const q = c({ adultos: 150, fecha: '2027-05-15' }); assert.equal(q.liquidar, '2027-04-25'); assert.equal(q.vigencia, '2027-01-06'); assert.match(q.fecha_texto, /sábado/);
  assert.equal(c({ adultos: 150, fecha: '2027-02-31' }).fecha, '');
});
test('el PDF abre y trae el total, el nombre con acentos y el aviso de demo', (t) => {
  const a = almacen(mkdtempSync(join(tmpdir(), 'cot-'))), r = a.crear('toyuri', demo, { nombre: 'Íñigo Peña 🎉 (mamá)', adultos: 145, ninos: 10, paquete: 'vip' }, 'call_1');
  assert.deepEqual(a.deLlamada('call_1'), r.tarjeta); assert.equal(a.leer('../../etc/pas'), null);
  const b = pdf(demo, a.leer(r.tarjeta.id)); assert.equal(b.subarray(0, 8).toString(), '%PDF-1.4');
  const f = join(mkdtempSync(join(tmpdir(), 'cot-')), 'a.pdf'); writeFileSync(f, b);
  let txt; try { txt = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); } catch { return t.skip('sin pdftotext'); }
  assert.match(txt, /Íñigo Peña/); assert.match(txt, /\$156,350/); assert.match(txt, /No es una cotización oficial/); assert.match(txt, /mariachi/);
});
test('por chat y por llamada: la tarjeta llega a la página y el PDF se descarga', async () => {
  let vuelta = 0;
  const ia = createServer((q, s) => { q.resume(); q.on('end', () => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify(vuelta++ ? { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Listo, son $124,500.' }] }
    : { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't', name: 'cotizar_evento', input: { nombre: 'Laura', adultos: 150, paquete: 'gold' } }] })); }); });
  await new Promise((ok) => ia.listen(0, '127.0.0.1', ok));
  const puerto = 20000 + (process.pid % 20000), b = `http://127.0.0.1:${puerto}`;
  const p = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], { stdio: 'ignore', env: { PATH: process.env.PATH, PORT: String(puerto), HOST: '127.0.0.1', LLAMADAS_DATOS: mkdtempSync(join(tmpdir(), 'cot-')), ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: `http://127.0.0.1:${ia.address().port}`, RETELL_API_KEY: 'r', HTTPS_PROXY: '' } });
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(`${b}/salud`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    assert.equal((await (await fetch(`${b}/api/config?demo=toyuri`)).json()).cotiza, true);
    const d = await (await fetch(`${b}/api/chat?demo=toyuri`, { method: 'POST', body: JSON.stringify({ mensajes: [{ rol: 'user', texto: 'XV para 150, Gold, soy Laura' }] }) })).json();
    assert.equal(d.cotizacion.total, '$124,500 + IVA');
    const r = await fetch(b + d.cotizacion.url); assert.equal(r.headers.get('content-type'), 'application/pdf'); assert.ok((await r.arrayBuffer()).byteLength > 8000);
    assert.equal((await fetch(`${b}/cotizacion/aaaaaaaaaaaa.pdf`)).status, 404);
    const voz = (h) => fetch(`${b}/funciones/cotizar?demo=toyuri`, { method: 'POST', headers: h, body: JSON.stringify({ call: { call_id: 'call_9' }, args: { nombre: 'Ana', adultos: 120 } }) });
    assert.equal((await voz({})).status, 401);
    assert.match((await (await voz({ Authorization: `Bearer ${tokenFunciones('r')}` })).json()).resultado, /Paquete VIP: total \$126,000/);
    assert.match((await (await fetch(`${b}/api/cotizacion?llamada=call_9`)).json()).cotizacion.total, /Desde \$96,000/);
    assert.equal((await (await fetch(`${b}/api/cotizacion?llamada=otra`)).json()).cotizacion, null);
  } finally { p.kill(); ia.close(); }
});
