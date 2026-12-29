// Factura un cobro de Stripe que se hizo cuando la facturación automática estaba apagada.
//   … scripts/facturar-cobro.js inhouse-work             enseña los cobros sin factura y cómo saldrían; no timbra nada
//   … scripts/facturar-cobro.js inhouse-work --timbrar   timbra el más reciente (es una factura real ante el SAT)
import * as db from '../src/db.js';
import { stripe, stripeOn } from '../src/billing.js';
import * as F from '../src/facturacion.js';
import { fiscalDe, REGIMENES, USOS_CFDI } from '../src/plan.js';

const slug = process.argv[2], timbrar = process.argv.includes('--timbrar');
const fin = (t, code = 0) => { console.log(t); process.exit(code); };
const pesos = (n) => `$${Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dia = (s) => new Date(s * 1000).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'long', year: 'numeric' });

db.openDb();
const c = db.listClients().find((x) => x.slug === slug);
if (!c) fin(`✖ No existe "${slug}" en el panel.`, 1);
const b = db.getBilling(c.id), f = fiscalDe(c), aj = F.ajustes();
if (!stripeOn() || !b.stripe_customer) fin('✖ No tiene cobros con Stripe.', 1);
if (!F.conectado()) fin('✖ Faltan las claves de Factura.com en el servidor.', 1);
if (!f?.rfc) fin('✖ Faltan sus datos de factura (los llena en su panel, en Pagos).', 1);
if (c.config?.sin_factura) fin('✖ Este cliente está marcado como "sin factura".', 1);
const hechas = F.porStripe(c.id);
const pagados = ((await stripe('GET', '/invoices', { customer: b.stripe_customer, status: 'paid', limit: 20 })).data || []).filter((i) => i.amount_paid > 0);
for (const i of pagados) if (hechas[i.id]?.status === 'emitida') console.log(`   ${dia(i.created)} · ${pesos(i.amount_paid / 100)} · ya facturado (${hechas[i.id].serie || ''}${hechas[i.id].folio || ''})`);
const faltan = pagados.filter((i) => hechas[i.id]?.status !== 'emitida');
if (!faltan.length) fin('✔ No hay cobros sin factura.');

const inv = faltan[0], lineas = F.conceptosDeStripe(inv, aj);
const sub = lineas.reduce((n, l) => n + l.Importe, 0), iva = lineas.reduce((n, l) => n + (l.Impuestos?.Traslados?.[0]?.Importe || 0), 0);
console.log(`${c.nombre}: ${faltan.length} cobro(s) sin factura. El más reciente es del ${dia(inv.created)}.`);
console.log(`   A nombre de:  ${f.razon_social || '(como está en Factura.com)'} · RFC ${f.rfc} · CP ${f.cp || '—'}`);
console.log(`   Régimen:      ${f.regimen || '—'} ${REGIMENES[f.regimen] || ''}`);
console.log(`   Uso:          ${f.uso || 'G03'} ${USOS_CFDI[f.uso || 'G03'] || ''}`);
for (const l of lineas) console.log(`   Concepto:     ${l.Descripcion} · clave SAT ${l.ClaveProdServ || 'FALTA'} · ${pesos(l.Importe)}`);
console.log(`   Subtotal ${pesos(sub)} + IVA ${pesos(iva)} = ${pesos(sub + iva)}`);
if (!aj.serie_id || !aj.clave_prod_serv) fin('\n✖ Falta la serie o la clave del SAT: ponlas en /admin/facturacion y dale Guardar. No timbré nada.', 1);
if (Math.abs(sub + iva - inv.amount_paid / 100) > 0.02) fin(`\n✖ No cuadra con lo cobrado (${pesos(inv.amount_paid / 100)}). No timbré nada; mándame esto.`, 1);
if (!timbrar) fin('\nNo timbré nada. Si todo está bien, corre lo mismo con --timbrar al final.');
const r = await F.facturarCobro(c, inv, { forzar: true });
const fac = r.factura || r.ya;
fin(fac?.status === 'emitida' ? `\n✔ FACTURA EMITIDA: ${fac.serie || ''}${fac.folio || ''} · ${pesos(fac.total)}` : `\n✖ No se timbró: ${fac?.error || r.error || r.omitida}`, fac?.status === 'emitida' ? 0 : 1);
