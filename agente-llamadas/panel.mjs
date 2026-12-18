// Manda cada llamada terminada al panel de Kuper (redes.kuper.media): ahí queda como lead,
// con el resumen y lo que se dijo. Se activa con PANEL_URL, PANEL_SLUG y PANEL_API_KEY en el .env.
//
// Cada minuto revisa en Retell las llamadas de los últimos 2 días que ya terminaron y manda las que falten.
// Las que ya se mandaron se anotan en datos/enviadas.json para no repetirlas (el panel tampoco las duplica).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { textoEvaluacion } from './evaluacion.mjs';
import { enviarRegistro } from './registro.mjs';

const RETELL = 'https://api.retellai.com';
const ESPERA_ANALISIS_MS = 10 * 60 * 1000; // si Retell no ha terminado el resumen, se espera hasta 10 min
const VENTANA_MS = 2 * 24 * 3600 * 1000;

export const hooks = { fetch: (...a) => fetch(...a) }; // pruebas

export function configPanel(env = process.env) {
  const url = String(env.PANEL_URL || '').replace(/\/+$/, ''), slug = env.PANEL_SLUG || '', key = env.PANEL_API_KEY || '';
  return url && slug && key ? { url, slug, key } : null;
}

/** Convierte una llamada de Retell en lo que espera el panel (POST /api/:slug/llamadas). */
export function aPanel(call) {
  const datos = call.call_analysis?.custom_analysis_data || {};
  const tipo = call.call_type === 'web_call' ? 'web' : call.direction === 'outbound' ? 'saliente' : 'entrante';
  const telLinea = tipo === 'entrante' ? call.from_number : tipo === 'saliente' ? call.to_number : null;
  const limpio = (v) => { const s = String(v ?? '').trim(); return s && !/^(n\/?a|no|ninguno|desconocido|null|none)$/i.test(s) ? s : null; };
  return {
    call_id: call.call_id,
    tipo,
    inicio: new Date(call.start_timestamp || Date.now()).toISOString(),
    duracion_s: Math.round((call.duration_ms ?? ((call.end_timestamp || 0) - (call.start_timestamp || 0))) / 1000) || 0,
    telefono: limpio(telLinea) || limpio(datos.telefono_cliente),
    nombre: limpio(datos.nombre_cliente) || limpio(datos.nombre_contacto),
    email: limpio(datos.correo_cliente) || limpio(datos.correo_contacto),
    // Si la demo pide evaluación (rúbrica), la calificación va al final del resumen (el panel guarda hasta 1500 caracteres).
    resumen: (() => { const r = limpio(call.call_analysis?.call_summary) || '', ev = textoEvaluacion(datos);
      return ev ? `${r.slice(0, Math.max(0, 1480 - ev.length))}${r ? '\n\n' : ''}${ev}`.slice(0, 1500) : r || null; })(),
    cita: datos.cita_agendada === true || datos.cita_agendada === 'true' || datos.resultado === 'cita',
    transcripcion: (call.transcript_object || [])
      .filter((t) => t.role === 'agent' || t.role === 'user')
      .map((t) => ({ rol: t.role === 'agent' ? 'agente' : 'lead', texto: t.content })),
  };
}

const SIN_CONTESTAR = /voicemail|no_answer|busy|dial_failed|invalid_destination|not_connected|machine/i;
const RESULTADOS = ['no_contesto', 'no_interesa', 'interesado', 'cita', 'no_llamar'];
/** Resultado de una llamada del agente de ventas para la lista de prospectos del panel. */
export function resultadoVentas(call) {
  const base = aPanel(call);
  const datos = call.call_analysis?.custom_analysis_data || {};
  const nadie = call.call_status !== 'ended' || SIN_CONTESTAR.test(String(call.disconnection_reason || '')) || !base.transcripcion.some((t) => t.rol === 'lead');
  return {
    ...base,
    resultado: nadie ? 'no_contesto' : RESULTADOS.includes(datos.resultado) ? datos.resultado : 'no_contesto',
    contacto: base.nombre, email: base.email,
  };
}

/**
 * ¿La asistente intentó pasar la llamada al equipo y nadie la tomó? Retell no tiene un solo campo para esto:
 * - disconnection_reason "call_transfer" (o "transfer_bridged"): la transferencia sí se conectó → no.
 * - disconnection_reason que contiene "transfer" pero indica falla ("transfer_failed", "transfer_cancelled",
 *   "transfer_no_answer"…) → sí.
 * - Se llamó a la función transferir_a_humano (aparece en transcript_with_tool_calls como tool_call_invocation)
 *   y la llamada NO terminó en una transferencia exitosa → sí (la asistente siguió o el cliente colgó esperando).
 * Solo cuenta para llamadas telefónicas entrantes con número de quien llamó.
 */
export function transferenciaFallida(call = {}) {
  const motivo = String(call.disconnection_reason || '').toLowerCase();
  if (call.call_type === 'web_call' || call.direction === 'outbound') return false;
  if (!String(call.from_number || '').replace(/\D/g, '')) return false;
  if (/^(call_transfer|transfer_bridged|transfer_success(ful)?)$/.test(motivo)) return false;
  if (/transfer/.test(motivo)) return true;
  const turnos = Array.isArray(call.transcript_with_tool_calls) ? call.transcript_with_tool_calls : [];
  return turnos.some((t) => /tool_call_invocation/.test(String(t.role || '')) && /transferir_a_humano|transfer/i.test(String(t.name || t.tool_name || '')));
}

/** Aviso al panel (correo al equipo) y, si la demo lo pide, plantilla de WhatsApp a quien llamó. */
export async function seguimientoTransferencia({ call, destino, panelUrl, seguimiento = null, negocio = '' }) {
  const datos = call.call_analysis?.custom_analysis_data || {};
  const tel = String(call.from_number || '').replace(/\D/g, '');
  const nombre = String(datos.nombre_cliente || '').trim();
  const post = (ruta, cuerpo) => hooks.fetch(`${panelUrl}/api/${encodeURIComponent(destino.slug)}/${ruta}`, {
    method: 'POST', headers: { Authorization: `Bearer ${destino.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  let whatsapp = null;
  if (seguimiento?.plantilla) {
    try {
      const r = await post('plantilla', { telefono: `+${tel}`, plantilla: seguimiento.plantilla, idioma: seguimiento.idioma || 'es_MX',
        parametros: [nombre.split(/\s+/)[0] || 'hola', negocio].filter((x, i) => i === 0 || x), motivo: 'llamada_transferida_sin_contestar' });
      whatsapp = r.ok ? 'enviado' : `error ${r.status}`;
    } catch (e) { whatsapp = `error ${e.message}`; }
  }
  const texto = [call.call_analysis?.call_summary ? `Resumen: ${call.call_analysis.call_summary}` : '', `Llamó desde +${tel}.`,
    whatsapp === 'enviado' ? 'Ya se le mandó un WhatsApp para retomar la conversación.' : whatsapp ? `No se pudo mandar el WhatsApp (${whatsapp}).` : 'Devuélvele la llamada o escríbele por WhatsApp.'].filter(Boolean).join('\n');
  const r = await post('avisos', { correo: true, urgente: true, titulo: 'Llamada transferida sin contestar', telefono: `+${tel}`, nombre: nombre || undefined, origen: 'llamada', texto });
  if (!r.ok) throw new Error(`aviso ${r.status}`);
  return { whatsapp };
}

const MAX_GRABACION = 80 * 1024 * 1024;
/** Baja la grabación de Retell (recording_url) y la sube al panel: POST /api/:slug/llamadas/:call_id/grabacion. */
export async function subirGrabacion({ call, destino, panelUrl }) {
  const url = String(call.recording_url || '');
  if (!/^https:\/\//.test(url)) return false;
  const a = await hooks.fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!a.ok) throw new Error(`descarga ${a.status}`);
  const buf = Buffer.from(await a.arrayBuffer());
  if (!buf.length || buf.length > MAX_GRABACION) throw new Error(`tamaño ${buf.length}`);
  const tipo = (String(a.headers.get('content-type') || '').split(';')[0].trim().toLowerCase().match(/^audio\/[\w.+-]+$/) || [])[0]
    || (/\.mp3(\?|$)/i.test(url) ? 'audio/mpeg' : 'audio/wav');
  const r = await hooks.fetch(`${panelUrl}/api/${encodeURIComponent(destino.slug)}/llamadas/${encodeURIComponent(call.call_id)}/grabacion`, {
    method: 'POST', headers: { Authorization: `Bearer ${destino.key}`, 'Content-Type': tipo }, body: buf });
  if (!r.ok) throw new Error(`panel ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return true;
}

const conEtiqueta = (datos, etiqueta) => (etiqueta ? { ...datos, nombre: datos.nombre ? `${datos.nombre} (demo ${etiqueta})` : `Demo ${etiqueta}`, resumen: `[Demo ${etiqueta}] ${datos.resumen || ''}`.trim() } : datos);

export function crearSincronizador({ key, agenteId, ventasId = null, demosIds = null, panel, archivo, log = console, principal = null }) {
  let enviadas = new Set();
  try { enviadas = new Set(JSON.parse(readFileSync(archivo, 'utf8'))); } catch { /* primera vez */ }
  // Transferencias sin contestar ya avisadas (se anotan aparte para no repetir el aviso).
  const archivoSeg = archivo.replace(/\.json$/, '') + '-transferencias.json';
  let avisadas = new Set();
  try { avisadas = new Set(JSON.parse(readFileSync(archivoSeg, 'utf8'))); } catch { /* primera vez */ }
  const guardarSeg = () => { try { mkdirSync(dirname(archivoSeg), { recursive: true }); writeFileSync(archivoSeg, JSON.stringify([...avisadas].slice(-3000))); } catch (e) { log.error(`[panel] ${e.message}`); } };
  const guardar = () => {
    try { mkdirSync(dirname(archivo), { recursive: true }); writeFileSync(archivo, JSON.stringify([...enviadas].slice(-3000))); }
    catch (e) { log.error(`[panel] no pude guardar ${archivo}: ${e.message}`); }
  };
  const retell = async (metodo, ruta, cuerpo) => {
    const r = await hooks.fetch(RETELL + ruta, { method: metodo, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    if (!r.ok) throw new Error(`Retell ${ruta} ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };

  let corriendo = false;
  async function sincronizar(ahora = Date.now()) {
    if (corriendo) return { omitido: true };
    corriendo = true;
    let enviadasAhora = 0;
    try {
      const id = await agenteId();
      const idVentas = ventasId ? await ventasId().catch(() => null) : null;
      // Demos de prospectos: sus llamadas también llegan al panel de Kuper, marcadas con el nombre de la demo.
      const demos = demosIds ? await demosIds().catch(() => []) : [];
      const etiquetaDe = new Map(demos.map((d) => [d.id, d.etiqueta]));
      // Demos que ya son clientes: sus llamadas van a SU panel (sin etiqueta de demo).
      const panelDe = new Map(demos.filter((d) => d.panel?.slug && d.panel?.key).map((d) => [d.id, d.panel]));
      // whatsapp_si_no_contestan y nombre del negocio de cada agente (principal y demos).
      // Demos con "registro" (correo de confirmación a quien llamó y aviso al equipo).
      const regDe = new Map(demos.filter((d) => d.cfg?.registro && d.panel).map((d) => [d.id, d.cfg]));
      const segDe = new Map([[id, principal], ...demos.map((d) => [d.id, d.seguimiento ? { ...d.seguimiento, negocio: d.etiqueta } : null])]);
      const lista = await retell('POST', '/v3/list-calls', {
        filter_criteria: { agent: [id, idVentas, ...demos.map((d) => d.id)].filter(Boolean).map((agent_id) => ({ agent_id })), call_status: { type: 'enum', op: 'in', value: ['ended', 'not_connected', 'error'] },
          start_timestamp: { type: 'number', op: 'ge', value: ahora - VENTANA_MS } },
        sort_order: 'descending', limit: 100,
      });
      for (const resumen of (lista.items || []).reverse()) {
        if (enviadas.has(resumen.call_id)) continue;
        const prospecto = resumen.metadata?.prospecto_id;
        const terminada = resumen.call_status === 'ended';
        if (!prospecto && !terminada) { enviadas.add(resumen.call_id); guardar(); continue; } // prueba web que no conectó
        if (terminada && !resumen.call_analysis && ahora - (resumen.end_timestamp || ahora) < ESPERA_ANALISIS_MS) continue; // aún sin resumen
        const call = await retell('GET', `/v2/get-call/${encodeURIComponent(resumen.call_id)}`);
        const [ruta, cuerpo] = prospecto
          ? [`prospectos/${encodeURIComponent(prospecto)}/resultado`, resultadoVentas({ ...resumen, ...call })]
          : ['llamadas', panelDe.has(call.agent_id || resumen.agent_id) ? aPanel(call) : conEtiqueta(aPanel(call), etiquetaDe.get(call.agent_id || resumen.agent_id))];
        const destino = panelDe.get(call.agent_id || resumen.agent_id) || panel;
        const r = await hooks.fetch(`${panel.url}/api/${encodeURIComponent(destino.slug)}/${ruta}`, {
          method: 'POST', headers: { Authorization: `Bearer ${destino.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
        });
        if (r.status === 404 && prospecto) { log.error(`[panel] prospecto ${prospecto} ya no existe`); enviadas.add(resumen.call_id); guardar(); continue; }
        if (!r.ok) throw new Error(`panel ${r.status}: ${(await r.text()).slice(0, 200)}`);
        enviadas.add(resumen.call_id); enviadasAhora += 1; guardar();
        // Grabación: se baja de Retell y se sube al panel para escucharla ahí (si falla, la llamada ya quedó registrada).
        if (!prospecto && call.recording_url) {
          try { await subirGrabacion({ call, destino, panelUrl: panel.url }); }
          catch (e) { log.error(`[panel] grabación ${call.call_id}: ${e.message}`); }
        }
        // Registro: confirmación a la persona y aviso al equipo, una sola vez por llamada.
        const regCfg = regDe.get(call.agent_id || resumen.agent_id);
        if (!prospecto && regCfg && !avisadas.has(`reg:${call.call_id}`)) {
          try { await enviarRegistro({ call, cfg: regCfg, destino, panelUrl: panel.url }); }
          catch (e) { log.error(`[panel] registro ${call.call_id}: ${e.message}`); }
          avisadas.add(`reg:${call.call_id}`); guardarSeg();
        }
        // Pidió hablar con alguien y nadie tomó la transferencia: aviso al equipo (y WhatsApp si la demo lo pide).
        if (!prospecto && !avisadas.has(call.call_id) && transferenciaFallida(call)) {
          const seg = segDe.get(call.agent_id || resumen.agent_id) || null;
          try { await seguimientoTransferencia({ call, destino, panelUrl: panel.url, seguimiento: seg?.plantilla ? seg : null, negocio: seg?.negocio || '' }); }
          catch (e) { log.error(`[panel] transferencia sin contestar ${call.call_id}: ${e.message}`); }
          avisadas.add(call.call_id); guardarSeg(); // una sola vez, aunque el aviso falle (no se insiste)
        }
      }
      return { enviadas: enviadasAhora };
    } catch (e) {
      log.error(`[panel] ${e.message}`);
      return { error: e.message, enviadas: enviadasAhora };
    } finally { corriendo = false; }
  }
  return { sincronizar, enviadas };
}

/** Arranca la sincronización cada minuto. Devuelve null si el panel no está configurado. */
export function iniciar({ key, agenteId, ventasId = null, demosIds = null, dirDatos, principal = null }) {
  const panel = configPanel();
  if (!panel || !key) return null;
  const s = crearSincronizador({ key, agenteId, ventasId, demosIds, panel, archivo: join(dirDatos, 'enviadas.json'), principal });
  setTimeout(() => s.sincronizar(), 5000);
  setInterval(() => s.sincronizar(), 60 * 1000).unref();
  console.log(`Llamadas -> panel ${panel.url} (${panel.slug})`);
  return s;
}
