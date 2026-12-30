import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'rev-')), SECRET_KEY: 'x', LOG_EVENTOS: '0', ADMIN_PASSWORD: 'maestra-123', SCHEDULER: '0' });
const db = await import('../src/db.js'), { createApp } = await import('../src/server.js'), { hashPassword } = await import('../src/crypto.js'), P = await import('../src/pipeline.js');
const correr = (...a) => { const r = spawnSync(process.execPath, ['--no-warnings', path.resolve(import.meta.dirname, '../scripts/demo-revisor.js'), ...a], { encoding: 'utf8', env: process.env }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
test('marca del revisor: ve lo de ejemplo, nada de otros clientes, no genera nada y se puede borrar', async () => {
  const otro = db.createClient({ slug: 'real', nombre: 'Cliente Real', perfil: {}, config: {}, credentials: {} });
  correr(); correr();
  const c = db.listClients().find((x) => x.slug === 'demo-meta');
  assert.equal(db.listPosts({ clientId: c.id }).length, 2);
  db.createUser({ email: 'r@x.mx', nombre: 'Meta', rol: 'cliente', client_id: c.id, password_hash: hashPassword('clave-larga-1') });
  const srv = createApp().listen(0); await new Promise((r) => srv.once('listening', r)); const u = `http://127.0.0.1:${srv.address().port}`;
  try {
    const l = await fetch(`${u}/entrar`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ email: 'r@x.mx', password: 'clave-larga-1' }) });
    const headers = { cookie: (l.headers.get('set-cookie') || '').split(';')[0] };
    const ver = async (r) => { const x = await fetch(u + r, { headers }); assert.equal(x.status, 200, r); const t = await x.text(); assert.ok(!t.includes('Cliente Real'), r); return t; };
    await ver('/app'); assert.match(await ver('/app/comentarios'), /¿Dónde están ubicados\?/);
    assert.match(await ver('/app/posts?t=publicadas'), /demo-meta-facebook\.jpg/); assert.match(await ver('/app/leads'), /Sample customer 1/);
    assert.notEqual((await fetch(`${u}/admin/clientes/${otro.id}`, { headers, redirect: 'manual' })).status, 200);
  } finally { srv.close(); srv.closeAllConnections(); }
  correr('--borrar');
  assert.deepEqual(db.listClients().map((x) => x.slug), ['real']); assert.equal(db.listUsers().filter((x) => x.rol === 'cliente').length, 0);
});
