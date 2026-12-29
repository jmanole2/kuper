// ¿Cuándo le cobra Stripe a un cliente de Kuper por primera vez? Sin --cobrar-hoy solo consulta, no cambia ni cobra nada.
//   node --env-file=.env scripts/primer-cobro.js inhouse-work
//   node --env-file=.env scripts/primer-cobro.js inhouse-work --cobrar-hoy   (cobra en ese momento: termina la prueba gratis,
//   o crea la mensualidad con la tarjeta que ya guardó si puso la tarjeta antes de que se cargara el plan)
import * as db from '../src/db.js';
import { stripe, stripeOn, tasaIva } from '../src/billing.js';
import { planDe, mensualidad, fiscalDe, ivaDe, desglose, etiquetaIva } from '../src/plan.js';

const slug = process.argv[2], cobrar = process.argv.includes('--cobrar-hoy');
const fin = (t, code = 0) => { console.log(t); process.exit(code); };
const pesos = (c) => `$${(c / 100).toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN`;
const dia = (s) => new Date(s * 1000).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const FACTURA = { paid: 'PAGADO', open: 'PENDIENTE', draft: 'en borrador', void: 'anulado', uncollectible: 'no cobrado' };
const ESTADO = { trialing: 'en prueba gratis', active: 'activa', past_due: 'con pago atrasado', incomplete: 'falta que se complete el pago', unpaid: 'sin pagar', paused: 'en pausa' };

db.openDb();
const c = db.listClients().find((x) => x.slug === slug);
if (!c) fin(`✖ No existe "${slug}" en el panel.`, 1);
if (!stripeOn()) fin('✖ Falta configurar Stripe en el panel.', 1);
const b = db.getBilling(c.id), plan = planDe(c);
console.log(c.nombre);
console.log(`   Prueba gratis en el panel: ${plan.prueba_hasta ? `hasta ${plan.prueba_hasta}` : 'no tiene'}`);
console.log(`   Datos para factura: ${fiscalDe(c)?.rfc ? 'guardados' : 'FALTAN (sin ellos no sale la factura)'}`);
if (!b.stripe_customer) fin('✖ Aquí todavía no ha puesto tarjeta. ¿La puso en otro lado (Meta, por ejemplo)?');

const facturas = (await stripe('GET', '/invoices', { customer: b.stripe_customer, limit: 10 })).data || [];
for (const i of facturas) console.log(`   Cobro ${dia(i.created)}: ${pesos(i.total)} · ${FACTURA[i.status] || i.status}`);
const subs = (await stripe('GET', '/subscriptions', { customer: b.stripe_customer, status: 'all', limit: 10 })).data || [];
const vivas = subs.filter((s) => !['canceled', 'incomplete_expired'].includes(s.status));
const terminarPrueba = () => {
  const cl = db.getClient(c.id);
  if (cl.config?.plan?.prueba_hasta) db.updateClient(c.id, { config: { ...cl.config, plan: { ...cl.config.plan, prueba_hasta: '' } } });
};
if (!vivas.length) await sinMensualidad();
async function sinMensualidad() {
  // La tarjeta que guardó: la predeterminada o la única que tenga.
  const cust = await stripe('GET', `/customers/${b.stripe_customer}`, { expand: ['invoice_settings.default_payment_method'] });
  const pms = (await stripe('GET', '/payment_methods', { customer: b.stripe_customer, type: 'card', limit: 10 })).data || [];
  const pm = cust.invoice_settings?.default_payment_method || (pms.length === 1 ? pms[0] : null);
  console.log(`   Tarjeta: ${pm?.card ? `${pm.card.brand} terminación ${pm.card.last4}` : pms.length ? `tiene ${pms.length} y ninguna es la principal` : 'NO QUEDÓ GUARDADA (abrió la página de pago, pero no terminó)'}`);
  if (!mensualidad(c)) fin(`⚠ FALTA EL MONTO: su plan no tiene mensualidad en el panel, por eso no hay fecha ni cobro.\n   Ponlo en ${process.env.PUBLIC_BASE_URL || ''}/admin/clientes/${c.id} → "Plan contratado y cobro" → "Conceptos a cobrar", y corre esto otra vez.`);
  const iva = ivaDe(c), cent = (n) => Math.round(Number(n) * 100);
  for (const x of plan.conceptos) console.log(`   ${x.nombre}: ${pesos(cent(x.monto))} ${etiquetaIva(iva)} · ${x.tipo === 'unico' ? 'una sola vez' : 'cada mes'}`);
  const total = plan.conceptos.reduce((n, x) => n + cent(desglose(x.monto, iva).total), 0);
  console.log(`   PRIMER COBRO: ${pesos(total)} en total · después ${pesos(cent(desglose(mensualidad(c), iva).total))} cada mes`);
  if (!pm) fin(`\n⚠ Falta la tarjeta. Pídele que entre a ${process.env.PUBLIC_BASE_URL || ''}/app/pagos → "Domiciliar mi tarjeta". ${plan.prueba_hasta ? 'Se le cobra al terminar su prueba.' : 'Se le cobra en ese momento.'}`);
  if (!cobrar) fin('   Fecha: ninguna todavía. Puso la tarjeta antes de que se cargara el monto, así que NO se cobra solo.\n\nNo cobré nada. Si el monto está bien, corre lo mismo con --cobrar-hoy al final.');
  if (plan.cobro !== 'stripe') fin('✖ En el panel dice que este cliente no paga con tarjeta; no cobré nada.', 1);
  const hoy = new Date().toISOString().slice(0, 10), llave = `${c.id}-${total}-${pm.id}-${hoy}`, tasa = await tasaIva(iva);
  const linea = async (x, k) => {
    const pr = await stripe('POST', '/products', { name: x.nombre, metadata: { client_id: c.id } }, { idem: `prod-${k}-${llave}` });
    return { quantity: 1, ...(tasa ? { tax_rates: [tasa] } : {}), price_data: { currency: 'mxn', product: pr.id, unit_amount: cent(x.monto), ...(x.tipo === 'unico' ? {} : { recurring: { interval: 'month' } }) } };
  };
  const items = [], unicos = [];
  for (const [k, x] of plan.conceptos.entries()) (x.tipo === 'unico' ? unicos : items).push(await linea(x, k));
  let n;
  try { // si el banco la rechaza, Stripe no crea la mensualidad: no queda nada a medias
    n = await stripe('POST', '/subscriptions', { customer: b.stripe_customer, default_payment_method: pm.id, items, ...(unicos.length ? { add_invoice_items: unicos } : {}), off_session: true, payment_behavior: 'error_if_incomplete', metadata: { client_id: c.id }, expand: ['latest_invoice'] }, { idem: `alta-${llave}` });
  } catch (e) { fin(`✖ No se cobró: ${e.message}\n   No quedó ninguna mensualidad creada.`, 1); }
  db.setBilling(c.id, { subscription_id: n.id, estado: 'al_corriente' });
  terminarPrueba();
  db.logEvent({ clientId: c.id, tipo: 'mensualidad_creada', detalle: 'Primer cobro con la tarjeta guardada' });
  fin(`✔ COBRADO: ${pesos(n.latest_invoice?.amount_paid ?? 0)}. Próximo cobro: ${dia(n.current_period_end)}`);
}
if (vivas.length > 1) fin(`⚠ Tiene ${vivas.length} mensualidades activas; hay que revisarlo en Stripe antes de cobrar. No hice nada.`);

const s = vivas[0];
const prox = await stripe('GET', '/invoices/upcoming', { subscription: s.id }).catch(() => null);
const monto = prox ? ` · ${pesos(prox.amount_due)}` : '';
console.log(`   Mensualidad: ${ESTADO[s.status] || s.status}`);
if (s.status !== 'trialing') {
  const pagado = facturas.some((i) => i.status === 'paid' && i.total > 0);
  fin(`   Próximo cobro: ${dia(s.current_period_end)}${monto}\n${pagado ? '✔ El primer pago YA salió.' : '⚠ No veo ningún pago hecho todavía.'}`);
}
console.log(`   PRIMER COBRO DE LA MENSUALIDAD: ${dia(s.trial_end)}${monto}`);
if (!cobrar) fin('\nNo cambié ni cobré nada. Para cobrar HOY, corre lo mismo con --cobrar-hoy al final.');
if (s.cancel_at_period_end) fin('✖ Esa mensualidad está por cancelarse; no cobré nada.', 1);

let r;
try {
  r = await stripe('POST', `/subscriptions/${s.id}`, { trial_end: 'now', proration_behavior: 'none', expand: ['latest_invoice'] }, { idem: `fin-prueba-${s.id}-${s.trial_end}` });
} catch (e) { fin(`✖ Stripe no lo permitió: ${e.message}`, 1); }
terminarPrueba();
db.logEvent({ clientId: c.id, tipo: 'prueba_terminada', detalle: 'Primer cobro adelantado' });
let inv = r.latest_invoice;
for (let i = 0; i < 5 && inv?.id && inv.status !== 'paid'; i++) {
  await new Promise((ok) => setTimeout(ok, Number(process.env.ESPERA_MS ?? 3000)));
  inv = await stripe('GET', `/invoices/${inv.id}`);
}
if (inv?.status === 'paid') fin(`✔ COBRADO: ${pesos(inv.amount_paid)}. Próximo cobro: ${dia(r.current_period_end)}`);
fin(`⚠ Ya terminó la prueba, pero el pago sigue "${FACTURA[inv?.status] || inv?.status}". No lo corras otra vez: revísalo en Stripe.${inv?.hosted_invoice_url ? ` Liga para pagar: ${inv.hosted_invoice_url}` : ''}`);
