// Bandeja: responder a mano desde el panel y tomar/devolver el control al agente.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'bandeja-')), SECRET_KEY: 'x', TIMEZONE: 'America/Mexico_City', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123' });
const db = await import('../src/db.js');
const agente = await import('../src/agente.js');
const { hashPassword } = await import('../src/crypto.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');
const perfil = { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] };
const c = db.createClient({ slug: 'sabor', nombre: 'Buen Sabor', perfil, config: { plan: { servicios: { chat: true } } }, credentials: { api_key: 'llave-123', agente_url: 'https://agente.sabor.test' } });
const otro = db.createClient({ slug: 'otro', nombre: 'Otro', perfil, config: { plan: { servicios: { chat: true } } }, credentials: {} });
db.addLeadMessage(c.id, { telefono: '+5215511112222', nombre: 'Luis', origen: 'whatsapp' }, { rol: 'lead', texto: 'Hola, ¿hay vacantes?' });
db.addLeadMessage(otro.id, { telefono: '+5215599990000', nombre: 'Ajeno', origen: 'whatsapp' }, { rol: 'lead', texto: 'secreto' });
const lead = db.listLeads(c.id)[0], ajeno = db.listLeads(otro.id)[0];
db.createUser({ email: 'rh@sabor.mx', nombre: 'Rocío RH', rol: 'cliente', client_id: c.id, password_hash: hashPassword('ClaveRocio2030') });

const llamadas = [];
let ventana = true, agenteViejo = false;
agente.hooks.fetch = async (url, opt) => {
  const body = JSON.parse(opt.body || '{}');
  llamadas.push({ url, body, auth: opt.headers.Authorization });
  const j = (s, x) => ({ ok: s < 300, status: s, json: async () => x });
  if (url.endsWith('/panel/estado')) return j(200, { humano: false, ventana_abierta: ventana });
  if (url.endsWith('/panel/enviar')) return ventana ? j(200, { ok: true, ...(body.archivo && !agenteViejo ? { archivo: true } : {}) }) : j(409, { error: 'ventana_cerrada' });
  if (url.endsWith('/panel/control')) return j(200, { ok: true, humano: body.humano });
  return j(404, {});
};

const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
async function login(email, password) {
  const r = await fetch(`${base}/entrar`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email, password }) });
  return (r.headers.get('set-cookie') || '').split(';')[0];
}
const get = (u, cookie) => fetch(`${base}${u}`, { headers: { cookie }, redirect: 'manual' });
const post = (u, cookie, body) => fetch(`${base}${u}`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body), redirect: 'manual' });

test('el cliente responde desde su panel y el agente se pausa', async () => {
  const ck = await login('rh@sabor.mx', 'ClaveRocio2030');
  const h = await (await get(`/app/leads/${lead.id}/chat`, ck)).text();
  assert.match(h, /Enviar por WhatsApp/);
  assert.match(h, /Tomar control/);
  const r = await post(`/app/leads/${lead.id}/responder`, ck, { texto: 'Hola Luis, sí hay vacante de mesero 🙂' });
  assert.equal(r.status, 302);
  const env = llamadas.find((l) => l.url === 'https://agente.sabor.test/panel/enviar');
  assert.deepEqual(env.body, { telefono: '+525511112222', texto: 'Hola Luis, sí hay vacante de mesero 🙂', autor: 'Rocío RH' });
  assert.equal(env.auth, 'Bearer llave-123', 'usa la llave del cliente');
  assert.equal(db.getLead(c.id, lead.id).control, 'humano');
  assert.match(await (await get('/app/leads', ck)).text(), /Atiende una persona/);
});

test('ventana de 24 h cerrada: avisa y no pierde lo escrito', async () => {
  ventana = false;
  const ck = await login('rh@sabor.mx', 'ClaveRocio2030');
  const r = await post(`/app/leads/${lead.id}/responder`, ck, { texto: '¿Sigues interesado?' });
  const h = await r.text();
  assert.equal(r.status, 400);
  assert.match(h, /24 h/);
  assert.match(h, /¿Sigues interesado\?<\/textarea>/);
  ventana = true;
});

test('devolver al agente y permisos', async () => {
  const admin = await login('', 'maestra-123');
  assert.equal((await post(`/admin/clientes/${c.id}/leads/${lead.id}/control`, admin, { humano: '0' })).status, 302);
  assert.deepEqual(llamadas.at(-1).body, { telefono: '+525511112222', humano: false });
  assert.equal(db.getLead(c.id, lead.id).control, 'bot');
  const ck = await login('rh@sabor.mx', 'ClaveRocio2030');
  assert.equal((await post(`/app/leads/${ajeno.id}/responder`, ck, { texto: 'x' })).status, 404, 'no responde chats de otra marca');
  const j = await (await get(`/app/leads/${lead.id}/chat.json`, ck)).json();
  assert.match(j.html, /hay vacantes/);
  // sin URL del agente no aparece la caja de respuesta
  db.addLeadMessage(otro.id, { telefono: '+5215599990000' }, { rol: 'agente', texto: 'hola' });
  assert.match(await (await get(`/admin/clientes/${otro.id}/leads/${ajeno.id}/chat`, admin)).text(), /Kuper tiene que conectar/);
  // la URL del agente debe ser https
  assert.equal((await post(`/admin/clientes/${otro.id}/agente-url`, admin, { agente_url: 'http://inseguro.test' })).status, 400);
  assert.equal((await post(`/admin/clientes/${otro.id}/agente-url`, admin, { agente_url: 'https://agente.otro.test/' })).status, 302);
  assert.equal(db.clientCredentials(db.getClient(otro.id)).agente_url, 'https://agente.otro.test');
});

test('el agente reporta la respuesta del equipo con su autor', async () => {
  const r = await fetch(`${base}/api/sabor/mensajes`, { method: 'POST', headers: { Authorization: 'Bearer llave-123', 'Content-Type': 'application/json' }, body: JSON.stringify({ telefono: '+5215511112222', rol: 'humano', texto: 'Te esperamos', autor: 'Rocío RH' }) });
  assert.equal(r.status, 200);
  const m = db.leadMessages(lead.id).at(-1);
  assert.equal(m.rol, 'humano');
  assert.equal(m.autor, 'Rocío RH');
});

test('manda un PDF desde el chat: se guarda en /media y el agente lo envía por WhatsApp', async () => {
  ventana = true;
  const ck = await login('rh@sabor.mx', 'ClaveRocio2030');
  assert.match(await (await get(`/app/leads/${lead.id}/chat`, ck)).text(), /Adjuntar PDF/);
  const envia = (archivo, tipo, nombre, texto = 'Te comparto la cotización') => {
    const f = new FormData(); f.append('texto', texto); if (archivo) f.append('archivo', new Blob([archivo], { type: tipo }), nombre);
    return fetch(`${base}/app/leads/${lead.id}/responder`, { method: 'POST', headers: { cookie: ck }, body: f, redirect: 'manual' });
  };
  llamadas.length = 0;
  const r = await envia('%PDF-1.4 prueba', 'application/pdf', 'Cotización Inhouse.pdf');
  assert.equal(r.status, 302);
  const env = llamadas.find((l) => l.url.endsWith('/panel/enviar'));
  assert.equal(env.body.texto, 'Te comparto la cotización');
  assert.equal(env.body.archivo.tipo, 'document'); assert.equal(env.body.archivo.nombre, 'Cotización Inhouse.pdf');
  const url = new URL(env.body.archivo.url);
  assert.match(url.pathname, /^\/media\/adjunto-\d+-[A-Za-z0-9_-]{12,}\.pdf$/);
  const bajado = await fetch(`${base}${url.pathname}`);
  assert.equal(bajado.status, 200); assert.equal(await bajado.text(), '%PDF-1.4 prueba', 'WhatsApp lo puede bajar');
  // Imagen → se manda como imagen.
  llamadas.length = 0;
  await envia('jpg', 'image/jpeg', 'foto.jpg', '');
  assert.equal(llamadas.find((l) => l.url.endsWith('/panel/enviar')).body.archivo.tipo, 'image');
  // Tipo no permitido.
  const malo = await envia('MZ', 'application/x-msdownload', 'virus.exe');
  assert.equal(malo.status, 400); assert.match(await malo.text(), /no se puede mandar/);
  // Agente viejo que no sabe mandar archivos: se avisa.
  agenteViejo = true;
  const viejo = await envia('%PDF', 'application/pdf', 'a.pdf');
  assert.equal(viejo.status, 400); assert.match(await viejo.text(), /todavía no sabe mandar archivos/);
  agenteViejo = false;
});

test('ventana cerrada: ofrece escribir gratis desde WhatsApp o mandar una plantilla (con costo)', async () => {
  const difusion = await import('../src/difusion.js');
  const m = db.createClient({ slug: 'casa', nombre: 'Casa', perfil, config: { plan: { servicios: { chat: true } } }, credentials: { api_key: 'k-casa', agente_url: 'https://agente.casa.test', whatsapp: { token: 'T', phone_id: 'PH', waba_id: 'W' } } });
  db.addLeadMessage(m.id, { telefono: '+5215533334444', nombre: 'Ana López', origen: 'whatsapp' }, { rol: 'lead', texto: 'Info del depa' });
  const l = db.listLeads(m.id)[0];
  const meta = [];
  difusion.hooks.fetch = async (url, opt = {}) => {
    meta.push({ url, body: opt.body ? JSON.parse(opt.body) : null });
    const j = (x) => ({ ok: true, status: 200, json: async () => x });
    if (url.includes('/message_templates')) return j({ data: [
      { name: 'seguimiento', language: 'es_MX', status: 'APPROVED', category: 'UTILITY', components: [{ type: 'BODY', text: 'Hola {{1}}, ¿sigues buscando depa?' }] },
      { name: 'con_foto', language: 'es_MX', status: 'APPROVED', category: 'MARKETING', components: [{ type: 'HEADER', format: 'IMAGE' }, { type: 'BODY', text: 'Mira' }] },
      { name: 'pendiente', language: 'es_MX', status: 'PENDING', category: 'MARKETING', components: [{ type: 'BODY', text: 'x' }] }] });
    if (url.endsWith('/PH/messages')) return j({ messages: [{ id: 'wamid.1' }] });
    return { ok: false, status: 404, json: async () => ({}) };
  };
  ventana = false;
  const admin = await login('', 'maestra-123');
  const h = await (await get(`/admin/clientes/${m.id}/leads/${l.id}/chat`, admin)).text();
  assert.match(h, /href="https:\/\/wa\.me\/525533334444"[^>]*>Abrir su chat en WhatsApp/);
  assert.match(h, /value="seguimiento\|es_MX"/);
  assert.doesNotMatch(h, /value="(con_foto|pendiente)\|/, 'solo plantillas aprobadas que el chat sabe llenar');
  assert.match(h, /value="Ana"/, 'prellena el nombre');
  const r = await post(`/admin/clientes/${m.id}/leads/${l.id}/plantilla`, admin, { plantilla: 'seguimiento|es_MX', v: 'Ana' });
  assert.equal(r.status, 302);
  const env = meta.find((x) => x.url.endsWith('/PH/messages'));
  assert.deepEqual(env.body.template, { name: 'seguimiento', language: { code: 'es_MX' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'Ana' }] }] });
  assert.equal(env.body.to, '525533334444');
  assert.ok(db.leadMessages(l.id).some((x) => x.texto === 'Hola Ana, ¿sigues buscando depa?'), 'queda en el historial como se leyó');
  const mal = await post(`/admin/clientes/${m.id}/leads/${l.id}/plantilla`, admin, { plantilla: 'seguimiento|es_MX', v: '' });
  assert.equal(mal.status, 400);
  assert.match(await mal.text(), /Llena los 1 dato/);
  ventana = true;
  const abierta = await (await get(`/admin/clientes/${m.id}/leads/${l.id}/chat`, admin)).text();
  assert.doesNotMatch(abierta, /Abrir su chat en WhatsApp/, 'con la ventana abierta no aparece');
});

test('al picar una tarjeta de estado (Nuevo, En conversación…) se ven solo esos leads', async () => {
  db.addLeadMessage(c.id, { telefono: '+5215577778888', nombre: 'Marta Ruiz', origen: 'whatsapp' }, { rol: 'lead', texto: 'Hola' });
  const marta = db.listLeads(c.id).find((x) => x.nombre === 'Marta Ruiz');
  db.getDb().prepare("UPDATE leads SET estado = 'conversacion' WHERE id = ?").run(marta.id);
  db.getDb().prepare("UPDATE leads SET estado = 'nuevo' WHERE id = ?").run(lead.id);
  const ck = await login('rh@sabor.mx', 'ClaveRocio2030');
  const todos = await (await get('/app/leads', ck)).text();
  assert.match(todos, /href="\/app\/leads\?est=conversacion"/);
  assert.match(todos, /Marta Ruiz/); assert.match(todos, />Luis</);
  const solo = await (await get('/app/leads?est=conversacion', ck)).text();
  assert.match(solo, /Marta Ruiz/);
  assert.doesNotMatch(solo, />Luis</, 'no muestra los de otro estado');
  assert.match(solo, /Mostrando solo <b>En conversación<\/b> \(1\)/);
  assert.match(solo, /href="\/app\/leads"[^>]*title="Quitar filtro"/, 'picar otra vez quita el filtro');
  assert.match(solo, /name="est" value="conversacion"/, 'los demás filtros lo conservan');
});

test('respuestas rápidas: se guardan para toda la marca y aparecen en el chat', async () => {
  const ck = await login('rh@sabor.mx', 'ClaveRocio2030');
  const r = await post(`/app/leads/${lead.id}/rapidas`, ck, { rapidas: 'Saludo\nHola {nombre}, ¿en qué te ayudo?\n---\nHorario\nAbrimos de 8 a 19 h.\n\nTe esperamos.\n---\n\n' });
  assert.equal(r.status, 302);
  assert.deepEqual(db.getClient(c.id).config.respuestas_rapidas, [{ titulo: 'Saludo', texto: 'Hola {nombre}, ¿en qué te ayudo?' }, { titulo: 'Horario', texto: 'Abrimos de 8 a 19 h.\n\nTe esperamos.' }]);
  const h = await (await get(`/app/leads/${lead.id}/chat`, ck)).text();
  assert.match(h, /<option value="0">Saludo<\/option><option value="1">Horario<\/option>/);
  assert.match(h, /const R=\["Hola \{nombre\}, ¿en qué te ayudo\?","Abrimos de 8 a 19 h\.\\n\\nTe esperamos\."\],N="Luis"/);
  assert.match(h, /Editar respuestas rápidas \(2\)/);
});
