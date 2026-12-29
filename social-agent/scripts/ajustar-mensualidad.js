// Cambia el precio de la mensualidad ya activa de un cliente de Kuper (en Stripe y en el panel).
//   … scripts/ajustar-mensualidad.js inhouse-work 3660                              solo enseña los números
//   … scripts/ajustar-mensualidad.js inhouse-work 3660 --aplicar                    precio nuevo desde el próximo cobro
//   … scripts/ajustar-mensualidad.js inhouse-work 3660 --aplicar --cobrar-diferencia  y además cobra hoy la diferencia de este mes
import * as db from '../src/db.js';
import { stripe, stripeOn, cobrarExtra, resumen } from '../src/billing.js';
import { planDe, ivaDe, desglose, etiquetaIva } from '../src/plan.js';

const [slug, precio] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const aplicar = process.argv.includes('--aplicar'), diferencia = process.argv.includes('--cobrar-diferencia');
const fin = (t, code = 0) => { console.log(t); process.exit(code); };
const pesos = (n) => `$${Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dia = (s) => new Date(s * 1000).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'long', year: 'numeric' });

db.openDb();
const c = db.listClients().find((x) => x.slug === slug), nuevo = Number(precio);
if (!c) fin(`✖ No existe "${slug}" en el panel.`, 1);
if (!(nuevo > 0)) fin('✖ Falta el precio nuevo, sin IVA y sin comas. Ejemplo: 3660', 1);
if (!stripeOn()) fin('✖ Falta configurar Stripe en el panel.', 1);
const b = db.getBilling(c.id), mensuales = planDe(c).conceptos.filter((x) => x.tipo !== 'unico'), iva = ivaDe(c);
if (!b.subscription_id) fin('✖ No tiene una mensualidad activa.', 1);
const s = await stripe('GET', `/subscriptions/${b.subscription_id}`), it = s.items?.data || [];
if (s.status !== 'active') fin(`✖ Su mensualidad está "${s.status}", no activa. No hice nada.`, 1);
if (it.length !== 1 || mensuales.length !== 1) fin('✖ Tiene más de un concepto mensual (o no coincide con el panel); hay que ajustarlo a mano. No hice nada.', 1);
const actual = it[0].price.unit_amount / 100, dif = Math.round((nuevo - actual) * 100) / 100;
if (!dif) fin(`✔ Ya está en ${pesos(actual)} ${etiquetaIva(iva)}. No hay nada que cambiar.`);
const txt = (m) => { const d = desglose(m, iva); return `${pesos(d.subtotal)} + ${pesos(d.iva)} de IVA = ${pesos(d.total)}`; };
console.log(c.nombre);
console.log(`   Hoy paga:        ${txt(actual)} al mes`);
console.log(`   Precio nuevo:    ${txt(nuevo)} al mes, desde el ${dia(s.current_period_end)}`);
if (dif > 0) console.log(`   Diferencia de este mes: ${txt(dif)} (sale en una factura aparte)`);
if (diferencia && dif < 0) fin('✖ El precio nuevo es menor: no hay diferencia que cobrar.', 1);
if (diferencia && desglose(dif, iva).total < 10) fin('✖ La diferencia es menor a $10 y Stripe no cobra tan poco.', 1);
if (!aplicar) fin('\nNo cambié ni cobré nada.');

const tasas = (it[0].tax_rates || []).map((t) => t.id);
const linea = {
  id: it[0].id, ...(tasas.length ? { tax_rates: tasas } : {}),
  price_data: { currency: 'mxn', product: it[0].price.product, unit_amount: Math.round(nuevo * 100), recurring: { interval: 'month' } },
};
try {
  await stripe('POST', `/subscriptions/${s.id}`, { proration_behavior: 'none', items: [linea] });
} catch (e) { fin(`✖ Stripe no lo permitió: ${e.message}. No cambié ni cobré nada.`, 1); }
const plan = c.config.plan;
db.updateClient(c.id, { config: { ...c.config, plan: { ...plan, conceptos: plan.conceptos.map((x) => (x.tipo === 'unico' ? x : { ...x, monto: nuevo })) } } });
db.logEvent({ clientId: c.id, tipo: 'mensualidad_ajustada', detalle: `${pesos(actual)} → ${pesos(nuevo)} ${etiquetaIva(iva)}` });
console.log(`✔ Precio cambiado. El ${dia(s.current_period_end)} se cobran ${pesos(desglose(nuevo, iva).total)}.`);
if (!diferencia) fin('   Este mes no se cobró nada más.');

let r;
try {
  await resumen(c); // guarda en el panel la tarjeta con la que paga
  // La tarjeta puede estar solo en la mensualidad: se deja como principal para que el cobro suelto la use.
  const pm = typeof s.default_payment_method === 'string' ? s.default_payment_method : s.default_payment_method?.id;
  if (pm) await stripe('POST', `/customers/${b.stripe_customer}`, { invoice_settings: { default_payment_method: pm } });
  r = await cobrarExtra(c, { monto: dif, concepto: `Ajuste de mensualidad: ${mensuales[0].nombre}`, idem: `ajuste-${s.id}-${Math.round(actual * 100)}-${Math.round(nuevo * 100)}` });
} catch (e) { r = { ok: false, error: e.message }; }
if (r.ok) fin(`✔ COBRADA la diferencia: ${pesos(desglose(dif, iva).total)}`);
fin(`⚠ El precio sí cambió, pero la diferencia NO se cobró: ${r.error}. No lo corras otra vez.${r.url ? ` Liga para pagarla: ${r.url}` : ''}`);
