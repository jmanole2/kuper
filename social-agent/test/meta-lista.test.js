import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..');
test('enseña lo aprobado y lo que falta, sin imprimir la clave', () => {
  const previo = `globalThis.fetch = async (u) => new Response(JSON.stringify({ data: /permissions/.test(String(u)) ? [{ permission: 'instagram_basic', status: 'live' }, { permission: 'pages_messaging', status: 'declined' }] : [] }));
    process.argv = ['node', 's']; await import('${RAIZ}/scripts/meta-lista.js');`;
  const r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', previo], { encoding: 'utf8', env: { ...process.env, SECRET_KEY: 'x', META_APP_ID: '123456', META_APP_SECRET: 'secretisimo' } }), t = r.stdout + r.stderr;
  assert.match(t, /✔ aprobado  instagram_basic/); assert.match(t, /✖ FALTA     pages_messaging/); assert.match(t, /Faltan 16: /); assert.ok(!t.includes('secretisimo'));
});
test('cada permiso que nombra el código está en la lista', () => {
  const lista = fs.readFileSync(path.join(RAIZ, 'scripts/meta-lista.js'), 'utf8');
  for (const f of fs.readdirSync(path.join(RAIZ, 'src'), { recursive: true }).filter((x) => String(x).endsWith('.js'))) {
    for (const p of fs.readFileSync(path.join(RAIZ, 'src', f), 'utf8').match(/\b(pages_(messaging|manage|read|show)\w*|instagram_(basic|manage|content)\w*|whatsapp_business_(messaging|management)|ads_(read|management)|business_management|leads_retrieval)\b/g) || []) assert.ok(lista.includes(p), `${p} (${f}) no está en la lista`);
  }
});
