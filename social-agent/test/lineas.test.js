// Líneas gráficas (diseños ya hechos) y horarios recomendados de Competencia.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'lin-')), SECRET_KEY: 'x', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123', SCHEDULER: '0' });
const { LINEAS, elegirLinea } = await import('../src/animator/lineas.js');
const { calcular } = await import('../src/horarios.js');
const db = await import('../src/db.js');
db.openDb(':memory:');

test('las líneas se turnan y respetan lo que pide el comentario', () => {
  const p = { lineas_graficas: ['luz', 'papel', 'eclipse', 'inventada'] };
  assert.equal(elegirLinea({}, []), null, 'sin elegir, diseña la IA como antes');
  assert.equal(elegirLinea(p, [{ linea: 'luz' }, { linea: 'papel' }]), 'eclipse');
  const vistas = []; for (let i = 0; i < 6; i++) vistas.unshift({ linea: elegirLinea(p, vistas) });
  for (let i = 1; i < 6; i++) assert.notEqual(vistas[i].linea, vistas[i - 1].linea);
  assert.equal(new Set(vistas.map((v) => v.linea)).size, 3);
  assert.equal(elegirLinea(p, vistas, { actual: 'papel', comentario: 'cambia el título' }), 'papel', 'si solo pide texto, el diseño no cambia');
  assert.notEqual(elegirLinea(p, vistas, { actual: 'papel', comentario: 'el diseño está feo' }), 'papel');
  assert.equal(elegirLinea(p, vistas, { actual: 'papel', comentario: 'usa la línea color' }), 'color');
  for (const l of Object.keys(LINEAS)) { new Function(`${LINEAS[l].codigo}`); assert.ok(fs.existsSync(new URL(`../assets/lineas/${l}.jpg`, import.meta.url)), `muestra de ${l}`); }
});

const post = (dia, hora, likes, tipo = 'IMAGE') => ({ fecha: new Date(Date.UTC(2026, 9, dia, hora + 6)).toISOString(), likes, comentarios: 0, tipo }); // CDMX = UTC-6
const cuenta = (n, base) => ({ cuenta: n, posts_recientes: [post(5, 19, base * 3, 'REEL'), post(6, 19, base * 3, 'REEL'), post(7, 9, base), post(8, 9, base), post(9, 9, base), post(12, 13, base), post(13, 13, base)] });
test('el horario sale de comparar cada cuenta consigo misma', () => {
  const r = calcular([cuenta('grande', 5000), cuenta('chica', 20)], [], 'America/Mexico_City');
  assert.equal(r.horas[0].hora, 19); assert.ok(r.horas[0].veces > 1.3);
  assert.equal(r.formatos[0].formato, 'Reels');
  assert.equal(r.cuentas, 2); assert.equal(r.propios, 0);
  const uno = calcular([cuenta('a', 10), { cuenta: 'viral', posts_recientes: [post(5, 3, 1e6), post(6, 11, 5), post(7, 11, 5), post(8, 11, 5), post(9, 11, 5)] }], [], 'America/Mexico_City');
  assert.ok(!uno.horas.some((h) => h.hora === 3), 'un post viral suelto no decide');
  assert.deepEqual(calcular([], [], 'America/Mexico_City').horas, []);
});
test('con 8 posts propios o más, los propios pesan', () => {
  const mios = Array.from({ length: 10 }, (_, i) => post(5 + i, i < 5 ? 8 : 19, i < 5 ? 90 : 10));
  const r = calcular([cuenta('a', 10)], mios, 'America/Mexico_City');
  assert.equal(r.propios, 10); assert.equal(r.horas[0].hora, 8);
});

test('panel: elegir líneas, aplicar la hora y usar un tema', async () => {
  const { createServer } = await import('../src/server.js').catch(() => ({}));
  const S = await import('../src/server.js');
  const crear = createServer || S.createApp || S.buildApp;
  assert.ok(crear, Object.keys(S).join());
  const c = db.createClient({ slug: 'k', nombre: 'Kuper', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] }, config: { instagram: { activo: true, hora: '10:00' } }, credentials: {} });
  db.saveCompetitorReport(c.id, { resumen: 'Haz reels', horarios: calcular([cuenta('a', 9), cuenta('b', 9)], [], 'America/Mexico_City'), plan: [{ tema: 'Cuánto cuesta una página', formato: 'carrusel', gancho: 'El precio real', por_que: '@a lo hizo' }], advertencias: ['dato'] }, {});
  const srv = crear().listen(0); const u = `http://127.0.0.1:${srv.address().port}`;
  try {
    const login = await fetch(`${u}/entrar`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ password: 'maestra-123' }) });
    const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    const ir = async (r, body) => fetch(u + r, { headers: { cookie, origin: u }, ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}) });
    let t = await (await ir(`/admin/clientes/${c.id}?tab=competencia`)).text();
    assert.match(t, /Publicar a las 19:00 \(hoy sale a las 10:00\)/); assert.match(t, /Cuánto cuesta una página/);
    await ir(`/admin/clientes/${c.id}/hora-instagram`, { hora: '19:00' });
    await ir(`/admin/clientes/${c.id}/temas`, { tema: 'Cuánto cuesta una página' });
    await ir(`/admin/clientes/${c.id}/lineas`, [['linea', 'luz'], ['linea', 'papel'], ['linea', '__proto__']]);
    const n = db.getClient(c.id);
    assert.equal(n.config.instagram.hora, '19:00'); assert.equal(n.config.instagram.activo, true);
    assert.equal(n.config.temas_pendientes[0].texto, 'Cuánto cuesta una página'); assert.deepEqual(n.perfil.lineas_graficas, ['luz', 'papel']);
    t = await (await ir(`/admin/clientes/${c.id}?tab=competencia`)).text(); assert.match(t, /Ya publicas a las 19:00/); assert.match(t, /En tu lista de temas/);
    t = await (await ir(`/admin/clientes/${c.id}?tab=config`)).text(); assert.match(t, /value="luz" checked/);
    assert.equal((await ir('/lineas/luz.jpg')).status, 200);
  } finally { srv.close(); srv.closeAllConnections(); }
});
