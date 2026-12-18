// Registro al terminar la llamada (p. ej. el concierge de Hit Mind): con los datos que tomó la asistente,
// 1) aviso por correo al equipo del cliente (panel → /avisos) con todo lo que se registró, y
// 2) confirmación a la persona: correo (panel → /confirmacion, con el SMTP del panel) y, si hay plantilla aprobada
//    de WhatsApp en el panel del cliente, también por WhatsApp (panel → /plantilla).
//
// En la demo: "registro": {
//   "titulo_aviso": "Nuevo registro · Better Call HITMIND",
//   "campos": [{ "nombre": "interes", "etiqueta": "Interés", "descripcion": "…" }, …],   // se piden al análisis de Retell
//   "correo": { "asunto": "…", "mensaje": "Hola {nombre}: …" },                          // confirmación por correo
//   "whatsapp_plantilla": "registro_hitmind", "whatsapp_idioma": "es_MX"                  // opcional ({{1}} = nombre)
// }

export const hooks = { fetch: (...a) => fetch(...a) }; // pruebas

const limpio = (v) => { const s = String(v ?? '').trim(); return s && !/^(n\/?a|no|ninguno|ninguna|desconocido|null|none|no lo dio|-)$/i.test(s) ? s : ''; };
const clave = (n) => `reg_${String(n).toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
export const correoValido = (c) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/i.test(String(c || ''));

/** Campos extra para el análisis de Retell (post_call_analysis_data). */
export function camposRegistro(cfg = {}) {
  return (cfg.registro?.campos || []).filter((c) => c?.nombre).map((c) => ({ type: 'string', name: clave(c.nombre), description: `${c.descripcion || c.etiqueta || c.nombre}. Vacío si no se mencionó.` }));
}

/** Lo que se registró en la llamada: nombre, correo, teléfono y los campos de la demo (en orden). */
export function datosRegistro(call = {}, cfg = {}) {
  const d = call.call_analysis?.custom_analysis_data || {};
  const tel = (limpio(d.telefono_cliente) || (call.direction !== 'outbound' && call.call_type !== 'web_call' ? String(call.from_number || '') : '')).replace(/\D/g, '');
  const correo = limpio(d.correo_cliente).toLowerCase().replace(/\s+/g, '');
  return {
    nombre: limpio(d.nombre_cliente),
    correo: correoValido(correo) ? correo : '',
    telefono: tel.length === 10 ? `52${tel}` : tel,
    campos: (cfg.registro?.campos || []).filter((c) => c?.nombre).map((c) => [c.etiqueta || c.nombre, limpio(d[clave(c.nombre)])]).filter(([, v]) => v),
  };
}

const primerNombre = (n) => String(n || '').trim().split(/\s+/)[0] || '';

/** Manda el aviso al equipo y la confirmación a la persona. Solo si dejó su nombre y un correo o teléfono. */
export async function enviarRegistro({ call, cfg, destino, panelUrl }) {
  const reg = cfg?.registro;
  if (!reg) return null;
  const r = datosRegistro(call, cfg);
  if (!r.nombre || (!r.correo && !r.telefono)) return { omitido: 'sin_datos' };
  const post = (ruta, cuerpo) => hooks.fetch(`${panelUrl}/api/${encodeURIComponent(destino.slug)}/${ruta}`, {
    method: 'POST', headers: { Authorization: `Bearer ${destino.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  const out = { correo: null, whatsapp: null, aviso: null };

  if (reg.correo && r.correo) {
    const mensaje = String(reg.correo.mensaje || '').replaceAll('{nombre}', primerNombre(r.nombre));
    try {
      const x = await post('confirmacion', { call_id: call.call_id, para: r.correo, nombre: r.nombre, telefono: r.telefono || undefined, asunto: reg.correo.asunto || `Recibimos tu solicitud · ${cfg.negocio}`, mensaje, detalles: r.campos });
      out.correo = x.ok ? 'enviado' : `error ${x.status}`;
    } catch (e) { out.correo = `error ${e.message}`; }
  }
  if (reg.whatsapp_plantilla && r.telefono) {
    try {
      const x = await post('plantilla', { telefono: `+${r.telefono}`, nombre: r.nombre, plantilla: reg.whatsapp_plantilla, idioma: reg.whatsapp_idioma || 'es_MX', parametros: [primerNombre(r.nombre)], motivo: 'registro_llamada', origen: 'llamada' });
      out.whatsapp = x.ok ? 'enviado' : `error ${x.status}`;
    } catch (e) { out.whatsapp = `error ${e.message}`; }
  }
  const texto = [
    ...r.campos.map(([k, v]) => `${k}: ${v}`),
    `Nombre: ${r.nombre}`, r.correo ? `Correo: ${r.correo}` : 'Correo: no lo dio', r.telefono ? `Teléfono: +${r.telefono}` : '',
    call.call_analysis?.call_summary ? `\nResumen: ${call.call_analysis.call_summary}` : '',
    `\nConfirmación a la persona: ${[out.correo === 'enviado' ? 'correo enviado' : r.correo ? `correo NO enviado (${out.correo})` : 'sin correo', out.whatsapp ? (out.whatsapp === 'enviado' ? 'WhatsApp enviado' : `WhatsApp NO enviado (${out.whatsapp})`) : ''].filter(Boolean).join(' · ')}.`,
  ].filter(Boolean).join('\n');
  const a = await post('avisos', { correo: true, titulo: reg.titulo_aviso || `Nuevo registro por teléfono · ${cfg.negocio}`, telefono: r.telefono ? `+${r.telefono}` : undefined, usuario: r.telefono ? undefined : r.correo, nombre: r.nombre, origen: 'llamada', texto });
  out.aviso = a.ok ? 'enviado' : `error ${a.status}`;
  if (!a.ok) throw new Error(`aviso ${a.status}`);
  return out;
}
