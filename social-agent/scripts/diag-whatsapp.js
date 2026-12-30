// ¿Por qué no llega al panel un mensaje de WhatsApp? Revisa el camino Meta → panel → agente → panel de una marca.
// Solo consulta: no cambia nada, no imprime tokens ni el texto de los mensajes.
//   node scripts/diag-whatsapp.js --slug=zero-latency --tel=3832     (tel: últimos dígitos del celular que hizo la prueba)
import * as db from '../src/db.js';
import { config } from '../src/config.js';

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) || '';
db.openDb();
const c = db.listClients().find((x) => x.slug === arg('slug')), D = db.getDb();
if (!c) { console.log('✖ No existe esa marca. Marcas:', db.listClients().map((x) => x.slug).join(', ')); process.exit(1); }
const cred = db.clientCredentials(c), w = cred.whatsapp || {}, tel = arg('tel').replace(/\D/g, ''), secretos = [w.token, config.whatsappApp.secret, cred.api_key].filter(Boolean);
const limpio = (s) => secretos.reduce((t, x) => t.replaceAll(x, '…'), String(s));
const di = (ok, t) => console.log(`${ok ? '✔' : '✖'} ${limpio(t)}`);
const mx = (sql) => (sql ? new Date(`${sql.replace(' ', 'T')}Z`).toLocaleString('es-MX', { timeZone: config.timezone }) : 'nunca');
const pide = async (url, token) => { const r = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(15000) }), j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error?.message || `respondió ${r.status}`); return j; };
const G = `https://graph.facebook.com/${config.whatsappApp.graph}`;

const n = (sql, ...a) => D.prepare(sql).get(...a);
console.log(`Marca: ${c.nombre} · WhatsApp ${w.numero || 'sin conectar'}`);
console.log(`Leads en total: ${n('SELECT COUNT(*) n FROM leads WHERE client_id = ?', c.id).n}`);
const u = n("SELECT MAX(m.created_at) f FROM lead_mensajes m JOIN leads l ON l.id = m.lead_id WHERE l.client_id = ?", c.id).f;
console.log(`Mensaje más reciente en el panel: ${mx(u)}`);
for (const e of D.prepare("SELECT tipo, detalle, created_at FROM events WHERE client_id = ? AND tipo LIKE 'whatsapp%' ORDER BY id DESC LIMIT 6").all(c.id)) console.log(`  · ${mx(e.created_at)} ${e.tipo}: ${limpio(e.detalle)}`);
if (tel) {
  const ls = D.prepare('SELECT * FROM leads WHERE client_id = ? AND telefono LIKE ?').all(c.id, `%${tel}`);
  if (!ls.length) di(false, `Ningún lead termina en ${tel}`);
  for (const l of ls) { const m = D.prepare('SELECT rol, created_at FROM lead_mensajes WHERE lead_id = ? ORDER BY id DESC LIMIT 3').all(l.id);
    di(true, `Lead ${l.id} termina en ${tel}: ${config.publicBaseUrl}/admin/clientes/${c.id}/leads/${l.id}/chat${l.ajena ? ' (marcado como ajeno)' : ''}`); for (const x of m) console.log(`    ${x.rol} · ${mx(x.created_at)}`); }
}
console.log('\nCamino del mensaje:');
try { const h = await pide(`${String(cred.agente_url).replace(/\/+$/, '')}/health`); di(h.live, `Agente encendido · WhatsApp ${h.live ? 'conectado' : 'SIN conectar'} · ${h.pausado ? 'en pausa' : 'SIN pausa'}`); } catch (e) { di(false, `Agente: ${e.message}`); }
if (w.token) {
  try { const p = await pide(`${G}/${w.phone_id}?fields=display_phone_number,status,platform_type,is_on_biz_app,code_verification_status`, w.token); di(p.status === 'CONNECTED', `Número en Meta: ${p.status} · ${p.platform_type} · app del celular: ${p.is_on_biz_app}`); } catch (e) { di(false, `Número en Meta: ${e.message}`); }
  try { const s = (await pide(`${G}/${w.waba_id}/subscribed_apps`, w.token)).data || [], a = s.find((x) => String(x.whatsapp_business_api_data?.id) === String(config.whatsappApp.id)); di(a, a ? `Cuenta suscrita a la app de Kuper · va a ${a.override_callback_uri || 'la dirección general de la app'}` : `La cuenta NO está suscrita a la app de Kuper (${s.length} apps)`);
    for (const x of s.filter((y) => y !== a)) console.log(`    otra app suscrita: ${x.whatsapp_business_api_data?.name}`); } catch (e) { di(false, `Suscripción: ${e.message}`); }
}
try {
  const s = ((await pide(`${G}/${config.whatsappApp.id}/subscriptions`, `${config.whatsappApp.id}|${config.whatsappApp.secret}`)).data || []).find((x) => x.object === 'whatsapp_business_account');
  const campos = (s?.fields || []).map((f) => f.name || f);
  for (const [k, t] of [['messages', 'mensajes que llegan'], ['smb_message_echoes', 'lo que contestan desde el celular'], ['history', 'historial'], ['smb_app_state_sync', 'contactos']]) di(campos.includes(k), `Aviso "${k}" (${t}): ${campos.includes(k) ? 'activado' : 'APAGADO en la app de Kuper'}`);
} catch (e) { di(false, `Avisos de la app: ${e.message}`); }
process.exit(0);
