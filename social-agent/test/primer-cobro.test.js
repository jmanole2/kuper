import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..');
/** Corre el script con un Stripe simulado; devuelve lo que imprime y lo que se le mandó a Stripe por POST. */
function corre(estado, args = [], { tarjeta = true, pago = 'paid', monto = 1000, guardada = true, rechazo = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cobro-'));
  const previo = `
    const posts = []; process.on('exit', () => console.log('POSTS ' + JSON.stringify(posts)));
    globalThis.fetch = async (u, o) => { const p = new URL(u).pathname; if (o.method === 'POST') posts.push(p + '?' + o.body);
      const sub = { id: 'sub_1', status: '${estado}', trial_end: 1799000000, current_period_end: 1799000000 };
      if (${rechazo} && /subscriptions$/.test(p) && o.method === 'POST') return new Response(JSON.stringify({ error: { message: 'Your card was declined.' } }), { status: 402 });
      const pm = { id: 'pm_1', card: { brand: 'visa', last4: '4242' } };
      const j = /customers\\/cus_1/.test(p) ? { invoice_settings: { default_payment_method: ${guardada} ? pm : null } } : /payment_methods/.test(p) ? { data: ${guardada} ? [pm] : [] } : /products/.test(p) ? { id: 'prod_1' }
        : /tax_rates/.test(p) ? { data: [{ id: 'txr_1', display_name: 'IVA', percentage: 16, inclusive: false, country: 'MX' }] }
        : /subscriptions$/.test(p) && o.method === 'POST' ? { id: 'sub_9', status: 'active', current_period_end: 1801000000, latest_invoice: { amount_paid: 696000 } } : /upcoming/.test(p) ? { amount_due: 116000 } : /invoices\\/in_1/.test(p) ? { id: 'in_1', status: '${pago}', amount_paid: 116000 }
        : /invoices$/.test(p) ? { data: [] } : o.method === 'POST' ? { ...sub, status: 'active', latest_invoice: { id: 'in_1', status: 'open' } } : { data: '${estado}' === 'nada' ? [] : [sub] };
      return new Response(JSON.stringify(j)); };
    const db = await import('${RAIZ}/src/db.js'); db.openDb();
    const c = db.createClient({ slug: 'x', nombre: 'X', perfil: { cliente: 'X', pilares_de_contenido: [] }, config: { plan: { iva: 'mas', conceptos: ${monto} ? [{ nombre: 'Agente', monto: ${monto}, tipo: 'mensual' }, { nombre: 'Alta', monto: 5000, tipo: 'unico' }] : [], prueba_hasta: '2027-01-03' } } });
    if (${tarjeta}) db.setBilling(c.id, { stripe_customer: 'cus_1' });
    process.on('exit', () => console.log('PRUEBA ' + db.getClient(c.id).config.plan.prueba_hasta + '\\nSUB ' + db.getBilling(c.id).subscription_id));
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
  for (const t of [corre('active', ['--cobrar-hoy']), corre('nada', ['--cobrar-hoy'], { monto: 0 }), corre('nada', ['--cobrar-hoy'], { guardada: false }), corre('nada'), corre('trialing', ['--cobrar-hoy'], { tarjeta: false })]) { assert.match(t, /POSTS \[\]/); assert.match(t, /Datos para factura/); }
});
test('tarjeta guardada antes de cargar el plan: enseña el total y solo cobra si se pide', () => {
  const v = corre('nada'); assert.match(v, /visa terminación 4242/); assert.match(v, /PRIMER COBRO: \$6,960\.00 MXN en total · después \$1,160\.00 MXN cada mes/);
  const t = decodeURIComponent(corre('nada', ['--cobrar-hoy'])); assert.match(t, /COBRADO: \$6,960\.00/); assert.match(t, /SUB sub_9/);
  assert.match(t, /items\[0\]\[price_data\]\[unit_amount\]=100000&items\[0\]\[price_data\]\[recurring\]\[interval\]=month/); assert.match(t, /add_invoice_items\[0\]\[price_data\]\[unit_amount\]=500000/); assert.match(t, /payment_behavior=error_if_incomplete/);
  const x = corre('nada', ['--cobrar-hoy'], { rechazo: true }); assert.match(x, /No se cobró: Your card was declined/); assert.match(x, /SUB (null|undefined)/); assert.match(x, /PRUEBA 2027-01-03/);
  assert.match(corre('nada', [], { monto: 0 }), /FALTA EL MONTO/);
});
