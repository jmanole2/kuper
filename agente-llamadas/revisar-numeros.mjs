// Revisa cómo están los números en Retell y si les están llegando llamadas (no imprime claves).
//   node --env-file=agente-llamadas/.env agente-llamadas/revisar-numeros.mjs +525597712509 +525597712588 +525597712591
import { listaAgentes } from './agentes.mjs';
const KEY = process.env.RETELL_API_KEY;
if (!KEY) { console.log('Falta RETELL_API_KEY en el .env'); process.exit(1); }
const api = async (m, ruta, body) => {
  const r = await fetch(`https://api.retellai.com${ruta}`, { method: m, headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  return { status: r.status, j: (() => { try { return JSON.parse(t); } catch { return t; } })() };
};
const nombres = await listaAgentes(KEY).catch((e) => { console.log(`(no pude leer los nombres de los agentes: ${e.message})`); return new Map(); });
for (const n of process.argv.slice(2).map((x) => x.replace(/[^+\d]/g, ''))) {
  console.log(`\n=== ${n}`);
  const { status, j } = await api('GET', `/get-phone-number/${encodeURIComponent(n)}`);
  if (status === 404) { console.log('✖ NO está en Retell → falta correr conectar-numero (o falló).'); continue; }
  if (status !== 200) { console.log(`✖ Retell respondió ${status}`); continue; }
  const ag = (j.inbound_agents || []).map((a) => nombres.get(a.agent_id) || a.agent_id).join(', ') || nombres.get(j.inbound_agent_id) || '(ninguno)';
  console.log(`✔ En Retell · contesta: ${ag}`);
  console.log(`  Tipo: ${j.phone_number_type || '?'} · SIP destino: ${j.termination_uri || j.sip_outbound_trunk_config?.termination_uri || '?'} · usuario SIP: ${j.sip_trunk_auth_username || j.sip_outbound_trunk_config?.auth_username ? 'sí' : 'no'}`);
  console.log(`  Webhook entrante: ${j.inbound_webhook_url ? j.inbound_webhook_url.replace(/([?&]t=)[^&]+/, '$1***') : '(ninguno)'}`);
  // Llamadas recientes del agente de ese número (se filtra por número aquí: Retell cambia seguido el formato de filtros).
  const agentes = (j.inbound_agents || []).map((a) => a.agent_id).concat(j.inbound_agent_id || []).filter(Boolean);
  const calls = await api('POST', '/v3/list-calls', { filter_criteria: { agent: agentes.map((agent_id) => ({ agent_id })) }, sort_order: 'descending', limit: 50 });
  const todas = calls.j?.items || (Array.isArray(calls.j) ? calls.j : []);
  const items = todas.filter((c) => String(c.to_number || '').replace(/[^+\d]/g, '') === n).slice(0, 8);
  if (calls.status !== 200) console.log(`  (no pude leer llamadas: ${calls.status} ${JSON.stringify(calls.j).slice(0, 160)})`);
  else if (!items.length) console.log('  Llamadas recibidas en este número: ninguna reciente → la llamada NO está llegando a Retell (se queda en Telcel/Telnyx).');
  else for (const c of items) console.log(`  ${new Date(c.start_timestamp || 0).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })} · desde ${String(c.from_number || '?').replace(/\d(?=\d{4})/g, '•')} · ${c.call_status} · ${c.disconnection_reason || ''}`);
}
