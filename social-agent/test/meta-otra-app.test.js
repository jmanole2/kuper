import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const GUION = path.resolve(import.meta.dirname, '../deploy/meta-otra-app.py'), CLAVE = 'a'.repeat(32), VIEJA = 'b'.repeat(32);
/** Corre el comando contra un Meta simulado, con las respuestas ya escritas. */
async function corre({ subs = [], clave = CLAVE, env = `META_APP_SECRET=${VIEJA}\nMETA_WEBHOOK_VERIFY_TOKEN=v\nPUBLIC_BASE_URL=https://p.mx\n` } = {}) {
  const posts = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (x) => { b += x; }).on('end', () => {
      const mal = !decodeURIComponent(req.url + b).includes(`|${CLAVE}`);
      if (req.method === 'POST') posts.push(Object.fromEntries(new URLSearchParams(b)));
      res.writeHead(mal ? 400 : 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(mal ? { error: { message: 'Error validating application' } } : /subscriptions/.test(req.url) ? { data: subs, success: true } : { name: 'AMG Atención' }));
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const ENV_PANEL = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'otra-app-')), '.env'); fs.writeFileSync(ENV_PANEL, env);
  const code = `import runpy,getpass,builtins,os\nos.geteuid=lambda:0\nos.chown=lambda *a:None\nbuiltins.input=lambda *_:'1234567890'\ngetpass.getpass=lambda *_:'${clave}'\nrunpy.run_path(${JSON.stringify(GUION)},run_name='__main__')`;
  const p = spawn('python3', ['-B', '-c', code], { env: { ...process.env, ENV_PANEL, GRAPH_URL: `http://127.0.0.1:${srv.address().port}`, SIN_REINICIO: '1', NO_PROXY: '*', no_proxy: '*' } });
  let t = ''; p.stdout.on('data', (x) => { t += x; }); p.stderr.on('data', (x) => { t += x; });
  await new Promise((ok) => p.on('close', ok)); srv.close();
  assert.ok(!t.includes(clave), 'no imprime la clave');
  return { t, posts, env: fs.readFileSync(ENV_PANEL, 'utf8') };
}
test('app nueva: guarda la clave sin tocar las demás y conecta sus mensajes al panel', async () => {
  const r = await corre();
  assert.match(r.t, /App "AMG Atención"[^]*Ahora manda los mensajes/);
  assert.match(r.env, new RegExp(`META_APP_SECRET=${VIEJA}[^]*META_OTRAS_APPS_SECRETS=${CLAVE}\n`));
  assert.equal(r.posts[0].callback_url, 'https://p.mx/webhooks/meta'); assert.equal(r.posts[0].object, 'page'); assert.match(r.posts[0].fields, /^messages,/);
  const c = await corre({ env: `${r.env.replace(/META_OTRAS.*\n/, '')}META_OTRAS_APPS_SECRETS=${'c'.repeat(32)}\n` });
  assert.match(c.env, new RegExp(`META_OTRAS_APPS_SECRETS=${'c'.repeat(32)},${CLAVE}\n`));
});
test('clave equivocada o app que ya apunta a otro lado: no cambia nada allá', async () => {
  const mal = await corre({ clave: 'd'.repeat(32) }); assert.match(mal.t, /no aceptó/); assert.doesNotMatch(mal.env, /META_OTRAS/);
  const otro = await corre({ subs: [{ object: 'page', callback_url: 'https://otro.mx', fields: ['messages'] }] }); assert.match(otro.t, /otra dirección/); assert.equal(otro.posts.length, 0);
  const ya = await corre({ subs: [{ object: 'page', callback_url: 'https://p.mx/webhooks/meta', active: true, fields: [{ name: 'messages' }] }] }); assert.match(ya.t, /Ya mandaba/); assert.equal(ya.posts.length, 0);
});
