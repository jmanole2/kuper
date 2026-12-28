// WhatsApp de un agente que vive en este servidor: Meta le escribe por el panel (/agente-wa/<slug>/webhook).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'alw-')), SECRET_KEY: 'x', ADMIN_PASSWORD: 'maestra-123', SCHEDULER: '0', LOG_EVENTOS: '0', META_APP_ID: '1', META_CONFIG_ID: '2', META_APP_SECRET: 'sec', PUBLIC_BASE_URL: 'https://panel.test' });
const db = await import('../src/db.js');
const router = await import('../src/metaRouter.js');
const agente = await import('../src/agente.js');
const W = await import('../src/whatsappSignup.js');
const { createApp } = await import('../src/server.js');
db.openDb(':memory:');
const alta = (slug, url) => db.createClient({ slug, nombre: slug, perfil: { cliente: slug, pilares_de_contenido: [] }, config: {}, credentials: { api_key: 'k', agente_url: url } });
const c = alta('zl', 'http://127.0.0.1:3430'); alta('otro', 'https://otro.test');
let pedidos = [], modo = 'ok';
router.hooks.fetch = async (url, o = {}) => { pedidos.push({ url, ...o }); if (modo === 'caido') throw new Error('ECONNREFUSED'); if (!o.method) return { ok: /verify_token=bueno/.test(url), text: async () => '123' }; return { ok: true }; };
const srv = createApp().listen(0); const U = `http://127.0.0.1:${srv.address().port}`; test.after(() => srv.close());
const manda = (slug, cuerpo, firma) => fetch(`${U}/agente-wa/${slug}/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': firma ?? router.firmar(Buffer.from(cuerpo), 'sec') }, body: cuerpo });

test('la verificación la contesta el agente', async () => {
  const v = (t, s = 'zl') => fetch(`${U}/agente-wa/${s}/webhook?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=123`);
  const r = await v('bueno'); assert.equal(r.status, 200); assert.equal(await r.text(), '123');
  assert.equal((await v('malo')).status, 403); assert.equal((await v('bueno', 'otro')).status, 404);
});
test('un mensaje firmado pasa tal cual; sin firma no; si el agente está caído Meta lo reintenta', async () => {
  const m = '{"object":"whatsapp_business_account","entry":[]}'; pedidos = [];
  assert.equal((await manda('zl', m)).status, 200);
  assert.equal(pedidos[0].url, 'http://127.0.0.1:3430/webhook'); assert.equal(pedidos[0].body.toString(), m); assert.equal(pedidos[0].headers['X-Hub-Signature-256'], router.firmar(Buffer.from(m), 'sec'));
  assert.equal((await manda('zl', m, 'sha256=x')).status, 401); assert.equal((await manda('otro', m)).status, 404); assert.equal(pedidos.length, 1);
  modo = 'caido'; assert.equal((await manda('zl', m)).status, 503); modo = 'ok';
});
test('al conectar el número, Meta recibe la dirección pública del panel', async () => {
  const p = []; const R = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  W.hooks.fetch = async (url, o = {}) => { p.push([String(url), o.body]); return R(/access_token/.test(url) ? { access_token: 't'.repeat(30) } : { id: '1', display_phone_number: '+52 55 0000 0000' }); };
  agente.hooks.fetch = async () => R({ ok: true });
  await W.conectar(db.getClient(typeof c === 'object' ? c.id : c), { code: 'x', waba_id: '10', phone_number_id: '20', evento: 'coexistencia' });
  const s = p.find(([u]) => /subscribed_apps/.test(u)); assert.equal(JSON.parse(s[1]).override_callback_uri, 'https://panel.test/agente-wa/zl/webhook');
});
