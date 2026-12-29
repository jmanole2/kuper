// ¿Cuándo le cobra Stripe a un cliente de Kuper por primera vez? Sin --cobrar-hoy solo consulta, no cambia ni cobra nada.
//   node --env-file=.env scripts/primer-cobro.js inhouse-work
//   node --env-file=.env scripts/primer-cobro.js inhouse-work --cobrar-hoy   (termina la prueba gratis: Stripe cobra en ese momento)
import * as db from '../src/db.js';
import { stripe, stripeOn } from '../src/billing.js';
import { planDe, mensualidad, fiscalDe } from '../src/plan.js';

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
if (!vivas.length) {
  const que = mensualidad(c) ? 'No hay ninguna mensualidad programada en Stripe: no se le va a cobrar nada.' : 'Su plan no tiene mensualidad cargada en el panel: no se le va a cobrar nada.';
  fin(`⚠ ${que} Mándame esto y lo vemos.`);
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
const cl = db.getClient(c.id); // la prueba también termina en el panel
if (cl.config?.plan?.prueba_hasta) db.updateClient(c.id, { config: { ...cl.config, plan: { ...cl.config.plan, prueba_hasta: '' } } });
db.logEvent({ clientId: c.id, tipo: 'prueba_terminada', detalle: 'Primer cobro adelantado' });
let inv = r.latest_invoice;
for (let i = 0; i < 5 && inv?.id && inv.status !== 'paid'; i++) {
  await new Promise((ok) => setTimeout(ok, Number(process.env.ESPERA_MS ?? 3000)));
  inv = await stripe('GET', `/invoices/${inv.id}`);
}
if (inv?.status === 'paid') fin(`✔ COBRADO: ${pesos(inv.amount_paid)}. Próximo cobro: ${dia(r.current_period_end)}`);
fin(`⚠ Ya terminó la prueba, pero el pago sigue "${FACTURA[inv?.status] || inv?.status}". No lo corras otra vez: revísalo en Stripe.${inv?.hosted_invoice_url ? ` Liga para pagar: ${inv.hosted_invoice_url}` : ''}`);
