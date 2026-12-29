import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..');
/** Corre el script con un Stripe simulado; imprime lo que quedó en el panel y lo que se mandó por POST. */
function corre(args, { rechazo = false } = {}) {
  const previo = `
    const posts = [];
    globalThis.fetch = async (u, o) => {
      const p = new URL(u).pathname.replace('/v1', '');
      if (o.method === 'POST') posts.push(p + '?' + decodeURIComponent(o.body || ''));
      const pm = { id: 'pm_1', card: { brand: 'visa', last4: '4242', exp_month: 1, exp_year: 2030 } };
      const sub = { id: 'sub_1', status: 'active', current_period_end: 1801000000, default_payment_method: pm, items: { data: [{ id: 'si_1', tax_rates: [{ id: 'txr_1' }], price: { unit_amount: 350000, product: 'prod_1' } }] } };
      if (${rechazo} && p.endsWith('/pay')) return new Response(JSON.stringify({ error: { message: 'declined' } }), { status: 402 });
      const j = p.endsWith('/pay') ? { id: 'in_2', status: 'paid' }
        : p.startsWith('/subscriptions') ? sub
        : p === '/tax_rates' ? { data: [{ id: 'txr_1', display_name: 'IVA', percentage: 16, inclusive: false, country: 'MX' }] }
        : p === '/invoices' && o.method === 'GET' ? { data: [] } : { id: 'in_2', hosted_invoice_url: 'https://liga' };
      return new Response(JSON.stringify(j));
    };
    const db = await import('${RAIZ}/src/db.js'); db.openDb();
    const c = db.createClient({ slug: 'x', nombre: 'X', perfil: { cliente: 'X', pilares_de_contenido: [] }, config: { plan: { iva: 'mas', conceptos: [{ nombre: 'Agente', monto: 3500, tipo: 'mensual' }] } } });
    db.setBilling(c.id, { stripe_customer: 'cus_1', subscription_id: 'sub_1' });
    process.on('exit', () => { console.log('MONTO ' + db.getClient(c.id).config.plan.conceptos[0].monto); console.log('POSTS ' + posts.length + ' ' + posts.join(' | ')); });
    process.argv = ['node', 's', 'x', ...${JSON.stringify(args)}];
    await import('${RAIZ}/scripts/ajustar-mensualidad.js');`;
  const env = { ...process.env, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ajuste-')), SECRET_KEY: 'x', STRIPE_SECRET_KEY: 'sk_test_x' };
  const r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', previo], { encoding: 'utf8', env });
  return r.stdout + r.stderr;
}

test('sin --aplicar solo enseña los números', () => {
  const t = corre(['3660', '--cobrar-diferencia']);
  assert.match(t, /\$3,660\.00 \+ \$585\.60 de IVA = \$4,245\.60/);
  assert.match(t, /\$160\.00 \+ \$25\.60 de IVA = \$185\.60/);
  assert.match(t, /MONTO 3500\nPOSTS 0/);
});
test('--aplicar cambia el precio sin cobrar nada', () => {
  const t = corre(['3660', '--aplicar']);
  assert.match(t, /MONTO 3660\nPOSTS 1 /);
  assert.match(t, /proration_behavior=none.*tax_rates\]\[0\]=txr_1.*unit_amount\]=366000/);
});
test('con --cobrar-diferencia cobra solo la diferencia, y avisa si el banco la rechaza', () => {
  const d = corre(['3660', '--aplicar', '--cobrar-diferencia']);
  assert.match(d, /COBRADA la diferencia: \$185\.60/);
  assert.match(d, /amount=16000&/);
  assert.match(corre(['3660', '--aplicar', '--cobrar-diferencia'], { rechazo: true }), /NO se cobró: declined.*https:\/\/liga/);
});
test('si ya está en ese precio no hace nada', () => {
  assert.match(corre(['3500', '--aplicar', '--cobrar-diferencia']), /nada que cambiar[^]*POSTS 0/);
});
