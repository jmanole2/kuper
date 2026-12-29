import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..');
/** Corre el script con un Stripe simulado; devuelve lo que imprime y lo que se le mandó a Stripe por POST. */
function corre(estado, args = [], { tarjeta = true, pago = 'paid' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cobro-'));
  const previo = `
    const posts = []; process.on('exit', () => console.log('POSTS ' + JSON.stringify(posts)));
    globalThis.fetch = async (u, o) => { const p = new URL(u).pathname; if (o.method === 'POST') posts.push(p + '?' + o.body);
      const sub = { id: 'sub_1', status: '${estado}', trial_end: 1799000000, current_period_end: 1799000000 };
      const j = /upcoming/.test(p) ? { amount_due: 116000 } : /invoices\\/in_1/.test(p) ? { id: 'in_1', status: '${pago}', amount_paid: 116000 }
        : /invoices$/.test(p) ? { data: [] } : o.method === 'POST' ? { ...sub, status: 'active', latest_invoice: { id: 'in_1', status: 'open' } } : { data: '${estado}' === 'nada' ? [] : [sub] };
      return new Response(JSON.stringify(j)); };
    const db = await import('${RAIZ}/src/db.js'); db.openDb();
    const c = db.createClient({ slug: 'x', nombre: 'X', perfil: { cliente: 'X', pilares_de_contenido: [] }, config: { plan: { conceptos: [{ nombre: 'Agente', monto: 1000, tipo: 'mensual' }], prueba_hasta: '2027-01-03' } } });
    if (${tarjeta}) db.setBilling(c.id, { stripe_customer: 'cus_1' });
    process.on('exit', () => console.log('PRUEBA ' + db.getClient(c.id).config.plan.prueba_hasta));
    process.argv = ['node', 's', 'x', ...${JSON.stringify(args)}]; await import('${RAIZ}/scripts/primer-cobro.js');`;
  const r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', previo], { encoding: 'utf8', env: { ...process.env, DATA_DIR: dir, SECRET_KEY: 'x', STRIPE_SECRET_KEY: 'sk_test_x', ESPERA_MS: '1' } });
  return r.stdout + r.stderr;
}

test('sin --cobrar-hoy solo dice la fecha: no manda nada a Stripe', () => {
  const t = corre('trialing');
  assert.match(t, /PRIMER COBRO DE LA MENSUALIDAD: .*2027.* · \$1,160\.00 MXN/); assert.match(t, /POSTS \[\]/); assert.match(t, /PRUEBA 2027-01-03/);
});
test('con --cobrar-hoy termina la prueba una sola vez y dice si se cobró', () => {
  const t = corre('trialing', ['--cobrar-hoy']);
  assert.match(t, /COBRADO: \$1,160\.00/); assert.match(t, /POSTS \["\/v1\/subscriptions\/sub_1\?trial_end=now[^"]*"\]/); assert.match(t, /PRUEBA \n/);
  assert.match(corre('trialing', ['--cobrar-hoy'], { pago: 'open' }), /No lo corras otra vez/);
});
test('si ya está activa, no hay mensualidad o no hay tarjeta, no cobra', () => {
  for (const t of [corre('active', ['--cobrar-hoy']), corre('nada', ['--cobrar-hoy']), corre('trialing', ['--cobrar-hoy'], { tarjeta: false })]) { assert.match(t, /POSTS \[\]/); assert.match(t, /Datos para factura/); }
});
