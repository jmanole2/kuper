import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..');
const TODOS = 'business_management pages_show_list pages_manage_metadata pages_messaging pages_read_engagement pages_read_user_content instagram_basic instagram_manage_comments instagram_manage_insights ads_read ads_management pages_manage_posts pages_manage_engagement instagram_content_publish'.split(' ');
const TOKEN = `EAA${'x'.repeat(40)}`;
function correr({ app = '123456', scopes = TODOS, paginas = ['Chubbies', 'Kuper Media'] } = {}) {
  const previo = `const ls = [];
    globalThis.fetch = async (u, o = {}) => { u = new URL(u); const p = u.pathname.replace(/^\\/v[\\d.]+\\//, ''), m = o.method || 'GET'; console.log('LLAMADA', m, p, m === 'GET' ? '' : String(o.body).replace(/access_token=[^&]*/, ''));
      let r = { data: [{ id: 'x1' }] };
      if (p === 'debug_token') r = { data: { app_id: '${app}', application: 'Otra', scopes: ${JSON.stringify(scopes)} } };
      if (p === 'me/accounts') r = { data: ${JSON.stringify(paginas.map((n, k) => ({ id: `pag${k}`, name: n, access_token: `tk${k}`, instagram_business_account: { id: `ig${k}` } })))} };
      if (p.endsWith('/picture')) r = { data: { url: 'https://foto' } };
      if (m === 'POST') r = { id: 'nuevo' };
      return new Response(JSON.stringify(r)); };
    process.argv = ['node', 's']; await import('${RAIZ}/scripts/meta-pruebas.js');`;
  const r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', previo], { input: TOKEN, encoding: 'utf8', env: { ...process.env, SECRET_KEY: 'x', META_APP_ID: '123456', META_APP_SECRET: 's' } });
  const t = r.stdout + r.stderr;
  assert.ok(!t.includes(TOKEN), 'no imprime el token');
  return { t, escribe: t.split('\n').filter((l) => /^LLAMADA (POST|DELETE)/.test(l)) };
}
test('usa los 14 permisos, y solo escribe en la página propia sin publicar nada', () => {
  const { t, escribe } = correr();
  for (const p of TODOS) assert.ok(t.includes(`✔ ${p}`), `${p}\n${t}`);
  assert.match(t, /Todas hechas/);
  assert.equal(escribe.length, 4, escribe.join('\n'));
  assert.match(escribe[0], /POST pag1\/feed .*published=false/); assert.match(escribe[1], /POST nuevo\/comments/);
  assert.match(escribe[2], /DELETE nuevo/); assert.match(escribe[3], /POST ig1\/media /);
  assert.ok(!t.includes('media_publish'));
});
test('sin la página propia en el token, no escribe en la de un cliente', () => {
  const { t, escribe } = correr({ paginas: ['Chubbies'] });
  assert.equal(escribe.length, 0); assert.match(t, /✖ pages_manage_posts: no encontré la página/);
});
test('token de otra app: no hace nada', () => { const { t, escribe } = correr({ app: '999' }); assert.match(t, /no de la de Kuper/); assert.equal(escribe.length, 0); });
test('dice qué permiso no trae el token', () => { assert.match(correr({ scopes: TODOS.filter((x) => x !== 'ads_read') }).t, /✖ ads_read: el token no lo trae/); });
