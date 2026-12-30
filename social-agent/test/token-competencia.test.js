import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..'), TOKEN = `EAA${'n'.repeat(40)}`;
const OK = ['instagram_basic', 'instagram_manage_insights', 'pages_read_engagement', 'ads_read'];
function correr({ scopes = OK, niega = false, paginas = [{ id: 'P1', name: 'K', access_token: 'tkpagina', instagram_business_account: { id: 'I1' } }] } = {}) {
  const env = { ...process.env, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'comp-')), SECRET_KEY: 'x', META_APP_ID: '1', META_APP_SECRET: 's' };
  const node = (codigo, input = '') => spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', codigo], { input, encoding: 'utf8', env });
  const s = node(`const db = await import('${RAIZ}/src/db.js'); const c = db.createClient({ slug: 'kuper-media', nombre: 'Kuper', perfil: {}, config: {}, credentials: { meta: { page_id: 'P1', ig_user_id: 'I1', page_token: 'viejo' } } });
    db.addCompetitor(c.id, 'rival');`);
  assert.equal(s.status, 0, s.stderr);
  const r = node(`globalThis.fetch = async (u) => { u = new URL(u); const p = u.pathname.replace(/^\\/v[\\d.]+\\//, ''), t = u.searchParams.get('access_token');
      let x = { data: [] }, st = 200;
      if (p === 'debug_token') x = { data: { app_id: '1', application: 'Kuper', is_valid: true, scopes: u.searchParams.get('input_token') === 'viejo' ? ['instagram_basic'] : ${JSON.stringify(scopes)} } };
      if (p === 'me/accounts') x = { data: ${JSON.stringify(paginas)} };
      if (p === 'I1') { if (${niega} || t !== 'tkpagina') { st = 400; x = { error: { message: 'no permission', code: 10 } }; } else x = { business_discovery: { username: 'rival', followers_count: 50, media: { data: [{ id: 1 }] } } }; }
      return new Response(JSON.stringify(x), { status: st }); };
    process.argv = ['node', 's']; await import('${RAIZ}/scripts/token-competencia.js');`, TOKEN);
  const t = r.stdout + r.stderr;
  assert.ok(!t.includes(TOKEN) && !t.includes('tkpagina'), 'no imprime tokens');
  const m = JSON.parse(node(`const db = await import('${RAIZ}/src/db.js'); console.log('@@' + JSON.stringify(db.clientCredentials(db.listClients()[0]).meta));`).stdout.split('@@')[1]);
  return { t, m };
}
test('lee la competencia, guarda aparte y no toca el token de publicar', () => {
  const { t, m } = correr();
  assert.match(t, /Token actual: .*le falta instagram_manage_insights, pages_read_engagement, ads_read/);
  assert.match(t, /Leí @rival: 50/);
  assert.equal(m.page_token, 'viejo'); assert.equal(m.competencia_token, 'tkpagina'); assert.equal(m.ads_token, TOKEN);
});
test('si Meta lo niega, faltan permisos o no ve la página, no guarda nada', () => {
  for (const [op, dice] of [[{ niega: true }, /Falta que Meta apruebe/], [{ scopes: OK.slice(0, 2) }, /marcando esos permisos/], [{ paginas: [] }, /no ve la página/]]) {
    const { t, m } = correr(op); assert.match(t, dice); assert.equal(m.competencia_token, undefined); assert.equal(m.ads_token, undefined);
  }
});
