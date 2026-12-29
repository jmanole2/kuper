import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = path.resolve(import.meta.dirname, '..');
function corre(args = [], { clave = '81112106', total = 406000, veces = 1, cp = '3720', terco = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'factura-'));
  const previo = `
    let timbres = 0, cp = '${cp}', cambios = 0;
    globalThis.fetch = async (u, o) => {
      const p = new URL(u).pathname, json = (j) => new Response(JSON.stringify(j), { headers: { 'content-type': 'application/json' } });
      if (p === '/v1/invoices') return json({ data: [{ id: 'in_1', number: 'K-1', created: 1798585000, amount_paid: ${total}, lines: { data: [{ amount: 350000, description: '1 × Agente de IA (at $3,500.00 / month)', tax_amounts: [{ amount: 56000, inclusive: false }] }] } }] });
      if (p === '/v1/clients/u1/update') { const b = JSON.parse(o.body); cambios++; if (!${terco}) cp = b.codpos; console.log('ENVIADO ' + o.body); return json({ status: 'success' }); }
      if (p.startsWith('/v1/clients/')) return json({ Data: { UID: 'u1', RFC: 'AAA010101AAA', RazonSocial: 'EMPRESA', CodigoPostal: cp, RegimenId: '601', Pais: 'MEX', Colonia: 'Centro', Contacto: { Email: 'otro@b.mx' } } });
      if (p === '/v4/cfdi40/create') { timbres++; return json({ response: 'success', UUID: 'U', uid: 'x', INV: { Serie: 'F', Folio: 7 } }); }
      return json({});
    };
    const db = await import('${RAIZ}/src/db.js'); db.openDb();
    if (!db.listClients().length) {
      const c = db.createClient({ slug: 'x', nombre: 'X', perfil: { cliente: 'X', pilares_de_contenido: [] }, config: { fiscal: { rfc: 'AAA010101AAA', razon_social: 'EMPRESA', cp: '03720', regimen: '601', uso: 'G03', correo: 'a@b.mx' } } });
      db.setBilling(c.id, { stripe_customer: 'cus_1' });
      db.kvSet('facturacion', JSON.stringify({ activo: false, serie_id: '5', serie_nombre: 'F', clave_prod_serv: '${clave}' }));
    }
    process.on('exit', () => console.log('TIMBRES ' + timbres + ' CAMBIOS ' + cambios));
    process.argv = ['node', 's', 'x', ...${JSON.stringify(args)}];
    await import('${RAIZ}/scripts/facturar-cobro.js');`;
  const env = { ...process.env, DATA_DIR: dir, SECRET_KEY: 'x', STRIPE_SECRET_KEY: 'sk_test_x', FACTURACOM_API_KEY: 'a', FACTURACOM_SECRET_KEY: 'b' };
  let r;
  for (let i = 0; i < veces; i++) r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', previo], { encoding: 'utf8', env });
  return r.stdout + r.stderr;
}

test('sin --timbrar enseña cómo saldría la factura y no timbra', () => {
  const t = corre();
  assert.match(t, /Subtotal \$3,500\.00 \+ IVA \$560\.00 = \$4,060\.00/);
  assert.match(t, /Concepto:     Agente de IA · clave/); // sin el texto en inglés de Stripe
  assert.match(t, /No timbré nada[^]*TIMBRES 0/);
});
test('--timbrar la emite aunque lo automático esté apagado, y nunca dos veces', () => {
  assert.match(corre(['--timbrar']), /FACTURA EMITIDA: F7 · \$4,060\.00\nTIMBRES 1/);
  assert.match(corre(['--timbrar'], { veces: 2 }), /No hay cobros sin factura[^]*TIMBRES 0/);
});
test('sin clave del SAT o si no cuadra con lo cobrado, no timbra', () => {
  assert.match(corre(['--timbrar'], { clave: '' }), /Falta la serie o la clave[^]*TIMBRES 0/);
  assert.match(corre(['--timbrar'], { total: 350000 }), /No cuadra[^]*TIMBRES 0/);
});
test('código postal con cero al inicio: si Factura.com lo tiene sin el cero, se corrige solo eso antes de timbrar', () => {
  const t = corre(['--timbrar']);
  assert.match(t, /"codpos":"03720","email":"otro@b\.mx"/); assert.match(t, /"colonia":"Centro"/); assert.match(t, /TIMBRES 1 CAMBIOS 1/);
  assert.match(corre(['--timbrar'], { cp: '03720' }), /TIMBRES 1 CAMBIOS 0/);
  assert.match(corre(['--timbrar'], { cp: '11590' }), /TIMBRES 1 CAMBIOS 0/); // otro CP: no se toca
  assert.match(corre(['--timbrar'], { terco: true }), /debe ser 03720\)[^]*TIMBRES 0/);
});
