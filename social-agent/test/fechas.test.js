// Publicaciones de fechas: el calendario, el formato que se pide en el tema y el botón del panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'fec-')), SECRET_KEY: 'x', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123', SCHEDULER: '0', GEMINI_TEXT_API_KEY: 'x' });
const { proximas } = await import('../src/fechas.js');
const { formatoPedido, elegirReceta, esSaludo } = await import('../src/rotacion.js');
const db = await import('../src/db.js');
const ia = await import('../src/llm/proveedor.js');
db.openDb(':memory:');

test('calendario: cruza de año, calcula las que se mueven y nunca queda vacío', () => {
  assert.deepEqual(proximas(new Date('2026-12-30T18:00:00Z')).map((f) => `${f.fecha} ${f.nombre}`).slice(0, 4), ['2026-12-31 Fin de año', '2027-01-01 Año nuevo', '2027-01-04 Inicio de año', '2027-01-06 Día de Reyes']);
  assert.ok(proximas(new Date('2027-06-10T18:00:00Z')).some((f) => f.nombre === 'Día del Padre' && f.fecha === '2027-06-20'));
  assert.ok(proximas(new Date('2027-10-20T18:00:00Z')).some((f) => f.nombre === 'Antes del Buen Fin' && f.fecha === '2027-11-05'));
  for (let m = 0; m < 12; m++) assert.ok(proximas(new Date(Date.UTC(2027, m, 20, 18))).length >= 3);
  assert.ok(proximas(new Date('2027-05-01T18:00:00Z')).filter((f) => /^(saludo|mensaje)/.test(f.tema)).every((f) => f.nombre === 'Día de las Pymes' || esSaludo(f.tema)));
});

test('el formato escrito en el tema manda; la palabra suelta no', () => {
  for (const [t, f] of [['haz un video de año nuevo', 'video_animado'], ['Reel de Reyes', 'video_animado'], ['inicio de año en carrusel', 'carrusel'], ['una imagen de navidad', 'imagen_estatica'], ['cuida la imagen de tu negocio', null], ['haz de año nuevo', null]]) assert.equal(formatoPedido(t), f, t);
  const r = (o) => elegirReceta({ perfil: {}, plataforma: 'instagram', ...o }).formato;
  assert.equal(r({ tema: 'haz un video de año nuevo' }), 'video_animado');
  assert.equal(r({ tema: 'haz de año nuevo' }), 'imagen_estatica');
  assert.equal(r({ tema: 'haz de año nuevo', perfil: { lineas_graficas: ['luz'] } }), 'video_animado');
  assert.equal(r({ tema: 'x', formato: 'carrusel' }), 'carrusel');
  assert.notEqual(r({ tema: 'un video de Reyes', formatosPermitidos: ['imagen_estatica'] }), 'video_animado');
});

test('botón: pide el tema y el formato, y lo programa para ese día', async () => {
  const pipe = await import('../src/pipeline.js'), { createApp } = await import('../src/server.js');
  const c = db.createClient({ slug: 'k', nombre: 'Kuper', perfil: { cliente: 'Kuper', pilares_de_contenido: [{ nombre: 'marca' }] }, config: { instagram: { activo: true, hora: '09:00', frecuencia: 'semanal' } } });
  const f = proximas().at(-1), textos = [];
  ia._reset(); ia.hooks.fetch = async (_u, o) => { textos.push(JSON.stringify(JSON.parse(o.body))); return new Response(JSON.stringify({ error: { message: 'alto' } }), { status: 400 }); };
  const srv = createApp().listen(0); await new Promise((r) => srv.once('listening', r)); const u = `http://127.0.0.1:${srv.address().port}`;
  try {
    const login = await fetch(`${u}/entrar`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ password: 'maestra-123' }) });
    const headers = { cookie: (login.headers.get('set-cookie') || '').split(';')[0], origin: u };
    const t = await (await fetch(`${u}/admin/clientes/${c.id}?tab=posts`, { headers })).text();
    assert.match(t, /Fechas que vienen/); assert.match(t, new RegExp(`value="${f.fecha}"`));
    const ir = (b) => fetch(`${u}/admin/clientes/${c.id}/fecha`, { method: 'POST', redirect: 'manual', headers, body: new URLSearchParams(b) });
    assert.equal((await ir({ fecha: '2020-01-01', formato: 'video_animado' })).status, 400);
    assert.equal((await ir({ fecha: f.fecha, formato: 'video_animado' })).status, 302);
    for (let i = 0; i < 60 && !textos.length; i++) await new Promise((r) => setTimeout(r, 50));
    assert.ok(textos[0].includes(f.tema)); assert.match(textos[0], new RegExp(`fecha_calculada[^0-9]+${f.fecha}`)); assert.match(textos[0], /video_animado/);
  } finally { srv.close(); srv.closeAllConnections(); }
});
