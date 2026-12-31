import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const TOKEN = `EAA${'z'.repeat(40)}`;
function correr(args = [], { scopes = ['ads_read'], falla = false } = {}) {
  const env = { ...process.env, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'vca-')), SECRET_KEY: 'x', LOG_EVENTOS: '0' };
  const previo = `globalThis.fetch = async (u) => { u = new URL(u); const p = u.pathname.split('/').slice(2).join('/');
    const R = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'content-type': 'application/json' } });
    if (p === 'debug_token') return R({ data: { app_id: '1', application: 'Kuper', is_valid: true, scopes: ${JSON.stringify(scopes)} } });
    if (${falla}) return R({ error: { message: 'Requires ads_read ${TOKEN}' } }, 400);
    if (p === 'me/adaccounts') return R({ data: [{ account_id: '11111111', name: 'Mia', currency: 'MXN', account_status: 1 }] });
    if (p === 'act_11111111/insights') return R({ data: [{ spend: '45.10' }] });
    return R({ error: { message: 'Ad account owner has NOT grant ads_read' } }, 400); };
    const db = await import('./src/db.js'); db.openDb();
    db.createClient({ slug: 'kuper-media', nombre: 'K', perfil: {}, config: { anuncios: { cuenta: 'act_22222222' } }, credentials: { meta: { ads_token: '${TOKEN}' } } });
    process.argv = ['node', 'x', ...${JSON.stringify(args)}]; process.on('exit', () => console.log('CUENTA=' + db.listClients()[0].config.anuncios.cuenta));
    await import('./scripts/ver-cuentas-anuncios.js');`;
  const r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', previo], { env, encoding: 'utf8' });
  assert.ok(!(r.stdout + r.stderr).includes(TOKEN), 'no imprime el token');
  return r.stdout + r.stderr;
}
test('muestra las cuentas y no cambia nada sin --usar', () => {
  const t = correr(['--cuenta=11111111']);
  assert.match(t, /Mia · 11111111/); assert.match(t, /✔ 11111111: se puede leer .*45\.10/); assert.match(t, /✖ 22222222/); assert.match(t, /CUENTA=act_22222222/);
});
test('--usar guarda solo si Meta deja leer la cuenta', () => {
  assert.match(correr(['--usar=11111111']), /CUENTA=act_11111111/);
  assert.match(correr(['--usar=33333333']), /No cambié la cuenta[\s\S]*CUENTA=act_22222222/);
});
test('dice si al token le falta ads_read', () => {
  const t = correr([], { scopes: [], falla: true });
  assert.match(t, /✖ ads_read/); assert.match(t, /✖ Lista de cuentas/);
});
