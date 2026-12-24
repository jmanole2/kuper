// Acuses de noche: solo a la lista, uno por noche, nada si ya contestó, urgencias de verdad pasadas y sin negar que es automático.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'acu-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123', SCHEDULER: '0', META_APP_SECRET: 'sec', META_APP_ID: '1', META_CONFIG_ID: '2' });
const db = await import('../src/db.js');
const A = await import('../src/acuses.js');
const S = await import('../src/whatsappSignup.js');
const { firmar } = await import('../src/metaRouter.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');
const FORM = { modo: 'encendido', email: 'yo@x.mx', contactos: 'Ana Ruiz | 55 1111 0001 | cliente\nBeto | 5511110002 | socio\nJon | 5511110003 | socio', urg_nombre: 'Jon', urg_telefono: '5511110003' };
let n = 0, wa = [], correos = [], cat = 'pide', falla = false;
A.hooks.fetch = async (_u, o) => { const b = JSON.parse(o.body); if (falla) return { ok: false, status: 400, json: async () => ({ error: { message: 'no' } }) }; wa.push([b.to, b.text.body]); return { ok: true, json: async () => ({ messages: [{ id: `out${++n}` }] }) }; };
A.hooks.send = async (m) => { correos.push(m); }; A.hooks.push = async () => {};
A.hooks.ia = async () => ({ data: { categoria: cat, resumen: 'quiere algo', sugerencia: 'va' } });
const nuevo = (o = {}) => { wa = []; correos = []; falla = false; cat = 'pide'; const id = db.createClient({ slug: `m${++n}`, nombre: 'M', perfil: { cliente: 'x', pilares_de_contenido: [] }, config: { acuses: {} }, credentials: { api_key: 'llave', agente_url: 'https://p/acuses/m', whatsapp: { token: 't', phone_id: '9' } } }).id; A.guardar(db.getClient(id), { ...FORM, ...o }); return id; };
const T = (h) => new Date(`2026-12-22T${h}:00-06:00`), T2 = (h) => new Date(`2026-12-23T${h}:00-06:00`);
const llega = (id, tel, texto, t, k = 'messages') => A.recibir(db.getClient(id), { entry: [{ changes: [{ value: { metadata: { phone_number_id: '9' }, [k]: [{ id: `in${++n}`, [k === 'messages' ? 'from' : 'to']: tel, timestamp: t.getTime() / 1000, type: 'text', text: { body: texto } }] } }] }] }, { ahora: t });
const rev = (id, t) => A.revisar(db.getClient(id), { ahora: t });
const ANA = '5215511110001', JON = '525511110003';

test('un acuse por noche, después de esperar, solo a la lista y solo de noche', async () => {
  const id = nuevo();
  assert.equal(llega(id, '525599999999', 'hola', T('21:00')), 0); assert.equal(llega(id, ANA, 'hola', T('15:00')), 0);
  llega(id, ANA, 'me cambias el logo? password: abc123', T('21:00'));
  await rev(id, T('21:05')); assert.equal(wa.length, 0);
  await rev(id, T('21:11')); assert.equal(wa.length, 1); assert.equal(wa[0][0], '525511110001'); assert.match(wa[0][1], /Ana/);
  assert.doesNotMatch(JSON.stringify(db.getDb().prepare('SELECT * FROM acuses_mensajes').all()), /abc123/);
  llega(id, ANA, 'y el banner', T('22:00')); await rev(id, T('22:30')); await rev(id, T('22:31')); assert.equal(wa.length, 1);
  await rev(id, T2('08:29')); assert.equal(correos.length, 0);
  await rev(id, T2('08:30')); await rev(id, T2('08:40')); assert.equal(correos.length, 1); assert.match(correos[0].html, /y el banner/); assert.match(correos[0].html, /Le contesté/);
});
test('si contestó desde su celular, no manda nada ni sale en el resumen; "gracias" no se contesta', async () => {
  const id = nuevo(); llega(id, ANA, 'hola', T('21:00')); llega(id, ANA, 'va', T('21:04'), 'message_echoes');
  await rev(id, T('21:30')); cat = 'nada'; llega(id, '525511110002', 'gracias', T('21:00')); await rev(id, T('21:40')); assert.equal(wa.length, 0);
  assert.deepEqual(A.juntar(db.getClient(id), '2026-12-22').map((x) => x.nombre), ['Beto']);
});
test('urgente: se pasa primero y luego se avisa; si no se pudo pasar, no se dice que sí', async () => {
  let id = nuevo(); cat = 'urgente'; llega(id, JON, 'buenas', T('10:00')); llega(id, ANA, 'se cayó la página', T('21:00')); await rev(id, T('21:11'));
  assert.deepEqual(wa.map((x) => x[0]), [JON, '525511110001']); assert.match(wa[0][1], /Aviso automático/); assert.match(wa[1][1], /se lo paso a Jon/); assert.equal(correos.length, 1);
  llega(id, ANA, 'sigue caída', T('21:20')); await rev(id, T('21:40')); assert.equal(wa.length, 2);
  id = nuevo(); cat = 'urgente'; llega(id, ANA, 'se cayó', T('21:00')); await rev(id, T('21:11')); // Jon sin ventana de 24 h
  assert.equal(wa.length, 1); assert.doesNotMatch(wa[0][1], /Jon/); assert.match(correos[0].text, /NO se le pasó/);
  id = nuevo(); llega(id, ANA, 'hola', T('21:00')); await rev(id, T('21:11')); cat = 'urgente'; llega(id, JON, 'x', T('21:12')); llega(id, ANA, 'se cayó', T('21:15')); await rev(id, T('21:26')); assert.equal(wa.filter((x) => /urgencia/.test(x[1])).length, 1); // urgente después del acuse
});
test('ensayo no manda nada; un envío fallido no se repite; la IA caída no contesta', async () => {
  let id = nuevo({ modo: 'ensayo' }); llega(id, ANA, 'hola', T('21:00')); await rev(id, T('21:11')); await rev(id, T2('08:30')); assert.equal(wa.length, 0); assert.match(correos[0].html, /habría contestado/);
  id = nuevo(); falla = true; llega(id, ANA, 'hola', T('21:00')); await rev(id, T('21:11')); falla = false; await rev(id, T('21:12')); assert.equal(wa.length, 0);
  id = nuevo(); const ia = A.hooks.ia; A.hooks.ia = async () => { throw new Error('caída'); }; llega(id, ANA, 'hola', T('21:00')); await assert.rejects(rev(id, T('21:11'))); assert.equal(wa.length, 0);
  await rev(id, T2('08:30')); assert.match(correos[0].html, /hola/); A.hooks.ia = ia;
});
test('reglas al guardar: el aviso de bot dice que es automático', () => {
  const id = nuevo(), c = db.getClient(id);
  assert.throws(() => A.guardar(c, { ...FORM, f_bot: 'no, soy yo' }), /automática/);
  assert.throws(() => A.guardar(c, { ...FORM, contactos: 'Ana | 123' }), /Revisa/); assert.throws(() => A.guardar(c, { ...FORM, urg_telefono: '5599990000' }), /Agrega también/);
});
test('webhook con firma, conexión con llave, y al conectar no se piden contactos ni historial', async () => {
  const id = nuevo(), slug = db.getClient(id).slug, srv = createApp().listen(0); await new Promise((r) => srv.once('listening', r));
  const u = `http://127.0.0.1:${srv.address().port}/acuses/${slug}`;
  try {
    const con = (k) => fetch(`${u}/panel/whatsapp`, { method: 'POST', headers: { Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' }, body: '{"verify_token":"vv"}' });
    assert.equal((await con('mala')).status, 401); assert.equal((await con('llave')).status, 200);
    assert.equal((await fetch(`${u}/webhook?hub.mode=subscribe&hub.verify_token=no&hub.challenge=7`)).status, 403);
    assert.equal(await (await fetch(`${u}/webhook?hub.mode=subscribe&hub.verify_token=vv&hub.challenge=7`)).text(), '7');
    const cuerpo = '{"entry":[]}', post = (f) => fetch(`${u}/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': f }, body: cuerpo });
    assert.equal((await post('sha256=00')).status, 401); assert.equal((await post(firmar(Buffer.from(cuerpo), 'sec'))).status, 200);
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/admin/clientes/${id}/acuses`, { redirect: 'manual' }); assert.notEqual(r.status, 200);
  } finally { srv.close(); }
  const { hooks: ag } = await import('../src/agente.js'); ag.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  const rutas = []; S.hooks.fetch = async (x) => { rutas.push(x.pathname); return { ok: true, json: async () => ({ access_token: 'tt', id: '9', display_phone_number: '+52' }) }; };
  await S.conectar(db.getClient(id), { code: 'c', waba_id: '8', phone_number_id: '9', evento: 'coexistencia' });
  assert.ok(rutas.some((x) => /subscribed_apps/.test(x))); assert.ok(!rutas.some((x) => /smb_app_data|register/.test(x))); assert.equal(A.ajustes(db.getClient(id)).modo, 'encendido');
});
test('la página se ve con los datos guardados', async () => {
  const V = await import('../src/web/views.js'), c = db.getClient(nuevo());
  const h = String(V.acusesPage(c, { aj: A.ajustes(c), wa: { conectado: false }, NOMBRES: A.NOMBRES })); assert.match(h, /Ana Ruiz \| 525511110001 \| cliente/); assert.doesNotMatch(h, /undefined|\[object/);
});
test('reenvío: a Jon le llega lo de los clientes, no lo de socios ni lo de quien no está en la lista; los nombres van sin apellido', async () => {
  const id = nuevo({ reenviar: '1', contactos: 'Karla Red One | +52 55 1111 0001 | cliente\nJoss (la fabrica) | 5511110004 | cliente\nBeto | 5511110002 | socio\nJonathan | +52 55 1111 0003 | socio' });
  llega(id, JON, 'x', T('10:00')); llega(id, ANA, 'cambias el logo? password: abc123', T('21:00')); llega(id, '525511110004', 'hola', T('21:00')); llega(id, '525511110002', 'hola', T('21:00')); llega(id, '525500001111', 'amigo', T('21:00'));
  await rev(id, T('21:11'));
  const jon = wa.filter((x) => x[0] === JON); assert.equal(jon.length, 2); assert.match(jon[0][1], /Aviso automático.*Karla Red One[^]*cambias el logo/); assert.doesNotMatch(jon[0][1], /abc123/);
  const a = wa.find((x) => x[0] === '525511110001')[1]; assert.match(a, /Karla/); assert.doesNotMatch(a, /Red One/); assert.match(wa.find((x) => x[0] === '525511110004')[1], /Joss,/); assert.equal(wa.length, 5);
  llega(id, ANA, 'y el banner', T('22:00')); await rev(id, T('22:11')); assert.equal(wa.length, 6); assert.doesNotMatch(wa[5][1], /cambias el logo/); // lo nuevo llega a Jon, sin otro acuse
  assert.equal(A.juntar(db.getClient(id), '2026-12-22').filter((x) => x.reenviado).length, 2);
  const sin = nuevo({ reenviar: '1' }); llega(sin, ANA, 'hola', T('21:00')); await rev(sin, T('21:11')); assert.deepEqual(wa.map((x) => x[0]), ['525511110001']); // sin ventana solo el acuse
});
test('amigo: frases de socio, pero lo que escribe sí se le pasa a Jon como lo de un cliente', async () => {
  const id = nuevo({ reenviar: '1', contactos: 'Ana Ruiz | 5511110001 | amigo\nJon | 5511110003 | socio' });
  llega(id, JON, 'x', T('10:00')); llega(id, ANA, 'me ayudas con algo', T('21:00')); await rev(id, T('21:11'));
  assert.deepEqual(wa.map((x) => x[0]), [JON, '525511110001']); assert.ok(A.FRASES.socio_pide.includes(wa[1][1]));
});
test('el tema entra en la frase; si es raro o no hay, va una frase sin tema', async () => {
  const aj = A.ajustes(db.getClient(nuevo())), c = aj.contactos[0], ia = A.hooks.ia;
  for (let i = 1; i < 9; i++) { const nn = `2026-12-0${i}`; assert.match(A.frase(aj, c, 'pide', nn, 'lo del logo'), /Ana.* lo del logo /); assert.doesNotMatch(A.frase(aj, c, 'pide', nn), /[{}]|undefined/); }
  assert.equal(A.frase(aj, c, 'archivo', '', 'lo del logo'), 'De lujo Ana, ya lo recibí, lo reviso y te aviso');
  assert.equal(A.limpiarTema('Lo de la cotización de Tressor.'), 'lo de la cotización de Tressor');
  for (const t of ['', null, 'el logo', 'lo de https://x.mx', 'lo de $500', 'lo del logo, ya quedó', 'lo de uno dos tres cuatro cinco seis siete ocho']) assert.equal(A.limpiarTema(t), '');
  const id = nuevo(); A.hooks.ia = async () => ({ data: { categoria: 'pide', tema: 'lo del logo', resumen: 'r', sugerencia: 's' } });
  llega(id, ANA, 'me cambias el logo?', T('21:00')); await rev(id, T('21:11')); A.hooks.ia = ia; assert.match(wa[0][1], /lo del logo/);
  assert.throws(() => A.guardar(db.getClient(id), { ...FORM, f_cliente_pide: 'va {tema}' }), /sin \{tema\}/);
  A.guardar(db.getClient(id), { ...FORM, f_socio_pide: 'va va amigo, lo checo\nok ok lo reviso', f_cliente_pide: 'mía' });
  const n2 = A.ajustes(db.getClient(id)).frases; assert.deepEqual(n2.socio_pide, A.FRASES.socio_pide); assert.deepEqual(n2.cliente_pide, ['mía']);
});
