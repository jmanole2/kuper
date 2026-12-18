// Confirmación por correo a quien se registró por teléfono (p. ej. el concierge de Hit Mind): el agente de llamadas
// manda nombre, correo, el mensaje de cierre y lo que se registró; aquí se manda con el SMTP del panel, a nombre del
// cliente y con "responder a" su correo de avisos. Una sola vez por llamada.
import * as db from './db.js';
import { config } from './config.js';
import { sendMail, smtpConfigured } from './notify.js';

export const hooks = { send: (m) => sendMail(m) }; // pruebas
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const correoValido = (c) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/i.test(String(c || ''));
const sinSaltos = (s, n) => String(s || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);

export function html(client, { nombre, mensaje, detalles = [] }) {
  const parrafos = String(mensaje).split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;white-space:pre-wrap">${esc(p.trim())}</p>`).join('');
  const filas = detalles.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#666;font-size:13px;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;font-size:14px">${esc(v)}</td></tr>`).join('');
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f4f4f4;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#111">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;padding:26px"><tr><td>
<div style="font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#888;margin-bottom:14px">${esc(client.nombre)}</div>
${parrafos}
${filas ? `<div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#888;margin:18px 0 6px">Tu solicitud</div><table cellpadding="0" cellspacing="0">${filas}<tr><td style="padding:6px 12px 6px 0;color:#666;font-size:13px">Nombre</td><td style="padding:6px 0;font-size:14px">${esc(nombre)}</td></tr></table>` : ''}
</td></tr></table></td></tr></table></body></html>`;
}

export async function enviar(client, b = {}) {
  const para = String(b.para || '').trim().toLowerCase();
  const nombre = sinSaltos(b.nombre, 120), mensaje = String(b.mensaje || '').slice(0, 3000).trim();
  if (!correoValido(para) || !mensaje) { const e = new Error('Falta un correo válido o el mensaje.'); e.status = 400; throw e; }
  const callId = String(b.call_id || '').slice(0, 80);
  const k = callId ? `confirmacion:${client.id}:${callId}` : '';
  if (k && db.kvGet(k)) return { ok: true, repetida: true };
  if (!smtpConfigured()) { const e = new Error('Falta configurar SMTP en el .env del panel.'); e.status = 503; throw e; }
  const detalles = (Array.isArray(b.detalles) ? b.detalles : []).slice(0, 12).map(([x, y]) => [sinSaltos(x, 60), String(y ?? '').slice(0, 400)]).filter(([x, y]) => x && y);
  const remitente = String(config.smtp.from || '').match(/<([^>]+)>/)?.[1] || config.smtp.from;
  const responder = String(client.config.notificaciones?.email || '').split(',')[0].trim();
  await hooks.send({
    from: `"${sinSaltos(client.nombre, 60).replace(/"/g, '')}" <${remitente}>`, to: para,
    ...(correoValido(responder) ? { replyTo: responder } : {}),
    subject: sinSaltos(b.asunto || `Recibimos tu solicitud · ${client.nombre}`, 140),
    text: [mensaje, detalles.length ? `\nTu solicitud:\n${detalles.map(([x, y]) => `- ${x}: ${y}`).join('\n')}\n- Nombre: ${nombre}` : ''].join('\n'),
    html: html(client, { nombre, mensaje, detalles }),
  });
  if (k) db.kvSet(k, new Date().toISOString());
  try {
    const tel = String(b.telefono || '').replace(/\D/g, '');
    const lead = db.upsertLead(client.id, tel ? { telefono: tel, nombre: nombre || undefined, email: para, origen: 'llamada' } : { usuario: para, nombre: nombre || undefined, email: para, origen: 'llamada' });
    db.logEvent({ clientId: client.id, tipo: 'confirmacion_correo', detalle: `${para}${lead?.id ? ` · lead ${lead.id}` : ''}` });
  } catch { db.logEvent({ clientId: client.id, tipo: 'confirmacion_correo', detalle: para }); }
  return { ok: true };
}
