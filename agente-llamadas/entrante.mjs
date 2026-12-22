// Llamadas por teléfono que entran al número del agente (p. ej. un número de Telnyx importado en Retell,
// al que el cliente desvía su línea de siempre). Antes de contestar, Retell nos pregunta aquí y decidimos:
//   - "atender": contesta la asistente.
//   - "transferir": la asistente solo saluda y pasa la llamada al equipo (botón "Pausar llamadas" del panel
//     o "Horario de la IA: solo fuera del horario del equipo" mientras el equipo está en horario).
// Si el panel no responde, contesta la asistente: nunca se pierde una llamada.

import { nombrar } from './prompt.mjs';

// El número del asesor no va en el repo (es público): numero_transferencia en la demo o TRANSFERIR_<DEMO> en el .env.
export const variableTransferencia = (clave) => `TRANSFERIR_${String(clave).toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`;
export const numeroTransferencia = (cfg, clave, env = process.env) => String(cfg?.numero_transferencia || env[variableTransferencia(clave)] || '').trim();

// Aviso de que la llamada se graba (ley de datos personales): "aviso_grabacion" en la demo, true (texto de usted) o el texto propio.
export const AVISO_GRABACION = 'Esta llamada puede ser grabada para darle un mejor servicio.';
export const avisoGrabacion = (cfg) => (cfg?.aviso_grabacion === true ? AVISO_GRABACION : typeof cfg?.aviso_grabacion === 'string' ? cfg.aviso_grabacion.trim() : '');
const conAviso = (aviso) => (aviso ? `${aviso} ` : '');

export const saludoTransferir = (negocio, aviso = '') => `Hola, gracias por llamar a ${negocio}. ${conAviso(aviso)}En un momento le comunico con un asesor.`;

/** Respuesta para el webhook "call_inbound" de Retell. turno = lo que contesta el panel ({ atiende, motivo }) o null. */
export function respuestaEntrante({ demo, clave, turno, infoPanel, transferencia }) {
  const transferir = Boolean(transferencia) && turno?.atiende === 'equipo';
  const variables = { modo_llamada: transferir ? 'transferir' : 'atender' };
  if (transferir) variables.saludo = nombrar(demo, saludoTransferir(demo.negocio, avisoGrabacion(demo)));
  if (infoPanel) variables.info_panel = infoPanel;
  return { call_inbound: { dynamic_variables: variables, metadata: { origen: `telefono-${clave}`, atiende: transferir ? 'equipo' : 'ia', motivo: turno?.motivo || 'sin_panel' } } };
}
