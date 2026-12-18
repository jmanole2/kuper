// Agente de llamadas conectado al HubSpot del cliente ("hubspot" en la demo, p. ej. demos/capitelle.json).
//
// Qué hace (cada minuto, solo si la demo tiene "hubspot" y el .env tiene HUBSPOT_TOKEN_<DEMO>):
//   1. Marcador: busca en HubSpot leads por llamar (nuevos, reintentos que ya tocan o marcados "pendiente" a mano,
//      y opcionalmente los de unas listas), respeta días, horario, intentos, tope diario y "no llamar",
//      lo marca "llamando" en HubSpot ANTES de marcar (así nunca se le llama dos veces) y le llama con Retell,
//      pasándole a la asistente lo que ya se sabe del lead.
//   2. Resultado: cuando Retell termina el análisis de la llamada, deja en HubSpot una nota con el resumen y la
//      transcripción, actualiza las propiedades (resultado, perfil, intentos, próximo intento), cambia la etapa
//      si la demo lo pide y crea una tarea para la asesora. También para las llamadas que entran por teléfono
//      (busca al contacto por su número y, si no existe, lo crea).
//
// El estado vive en HubSpot (propiedades kuper_*), así el equipo lo ve y no se pierde si se reinicia el servidor.
// Lo local (datos/hubspot-<demo>.json) solo evita repetir trabajo: llamadas procesadas, notas y tareas ya creadas.
//
// Seguridad: el token nunca se imprime. Con HUBSPOT_PRUEBA_<DEMO>="+5255...,+5233..." solo se llama a esos números.
// El marcador solo arranca con "marcar": true en la demo.
//
// Comandos (en el servidor, como usuario agente):
//   node --env-file=.env hubspot.mjs revisar capitelle     -> permisos, propiedades, listas, asesoras, cuántos leads hay
//   node --env-file=.env hubspot.mjs preparar capitelle    -> crea el grupo y las propiedades kuper_* (si faltan)
//   node --env-file=.env hubspot.mjs simular capitelle ID  -> qué le diría la asistente a ese contacto (no llama)
//   node --env-file=.env hubspot.mjs llamar capitelle ID   -> llama YA a ese contacto (prueba; ignora horario)

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { avisoGrabacion } from './entrante.mjs';

const HS = 'https://api.hubapi.com';
const RETELL = 'https://api.retellai.com';
export const hooks = { fetch: (...a) => fetch(...a), ahora: () => Date.now(), dormir: (ms) => new Promise((r) => setTimeout(r, ms)) };

const mayus = (clave) => String(clave).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
export const variableToken = (clave) => `HUBSPOT_TOKEN_${mayus(clave)}`;
export const variableDesde = (clave) => `RETELL_FROM_${mayus(clave)}`;
export const variablePrueba = (clave) => `HUBSPOT_PRUEBA_${mayus(clave)}`;

// ------------------------------------------------------------------ resultados y propiedades
export const RESULTADOS = ['interesado', 'cita', 'volver_a_llamar', 'no_interesa', 'no_llamar', 'pidio_humano', 'numero_equivocado', 'basura', 'no_contesto', 'buzon', 'revisar'];
const ETIQUETA_RESULTADO = { interesado: 'Interesada', cita: 'Agendó', volver_a_llamar: 'Pidió que le llamen después', no_interesa: 'No le interesa', no_llamar: 'Pidió no ser contactada',
  pidio_humano: 'Pidió hablar con una persona', numero_equivocado: 'Número equivocado', basura: 'Lead basura', no_contesto: 'No contestó', buzon: 'Buzón de voz', revisar: 'Revisar (sin clasificar)' };
export const ESTADOS = ['pendiente', 'llamando', 'reintentar', 'terminado', 'sin_contacto', 'no_llamar', 'telefono_invalido'];

const opciones = (xs, etiquetas = {}) => xs.map((v, i) => ({ label: etiquetas[v] || v, value: v, displayOrder: i }));
/** Propiedades que crea "preparar" (grupo "Agente de llamadas (Kuper)"). */
export const PROPIEDADES_KUPER = [
  { name: 'kuper_estado_llamada', label: 'Agente · estado de llamada', type: 'enumeration', fieldType: 'select', options: opciones(ESTADOS, { pendiente: 'Pendiente (llamar)', llamando: 'Llamando', reintentar: 'Reintentar', terminado: 'Terminado', sin_contacto: 'Sin contacto', no_llamar: 'No llamar', telefono_invalido: 'Teléfono inválido' }) },
  { name: 'kuper_intentos', label: 'Agente · intentos de llamada', type: 'number', fieldType: 'number' },
  { name: 'kuper_proximo_intento', label: 'Agente · próximo intento', type: 'datetime', fieldType: 'date' },
  { name: 'kuper_ultima_llamada', label: 'Agente · última llamada', type: 'datetime', fieldType: 'date' },
  { name: 'kuper_ultima_llamada_id', label: 'Agente · ID de la última llamada', type: 'string', fieldType: 'text' },
  { name: 'kuper_resultado_llamada', label: 'Agente · resultado', type: 'enumeration', fieldType: 'select', options: opciones(RESULTADOS, ETIQUETA_RESULTADO) },
  { name: 'kuper_resumen_llamada', label: 'Agente · resumen de la última llamada', type: 'string', fieldType: 'textarea' },
  { name: 'kuper_nivel_interes', label: 'Agente · nivel de interés', type: 'enumeration', fieldType: 'select', options: opciones(['alto', 'medio', 'bajo'], { alto: 'Alto', medio: 'Medio', bajo: 'Bajo' }) },
  { name: 'kuper_lead_basura', label: 'Agente · lead basura', type: 'bool', fieldType: 'booleancheckbox', options: [{ label: 'Sí', value: 'true', displayOrder: 0 }, { label: 'No', value: 'false', displayOrder: 1 }] },
  { name: 'kuper_no_llamar', label: 'Agente · no llamar', type: 'bool', fieldType: 'booleancheckbox', options: [{ label: 'Sí', value: 'true', displayOrder: 0 }, { label: 'No', value: 'false', displayOrder: 1 }] },
];
const GRUPO = { name: 'kuper_agente', label: 'Agente de llamadas (Kuper)' };

// ------------------------------------------------------------------ configuración de la demo
const LEER_DEFECTO = [
  { propiedad: 'firstname', etiqueta: 'Nombre' }, { propiedad: 'lastname', etiqueta: 'Apellido' },
  { propiedad: 'recent_conversion_event_name', etiqueta: 'Último formulario que llenó' }, { propiedad: 'first_conversion_event_name', etiqueta: 'Primer formulario' },
  { propiedad: 'lifecyclestage', etiqueta: 'Etapa del ciclo de vida' }, { propiedad: 'hs_lead_status', etiqueta: 'Estado del lead' },
];
/** Normaliza el bloque "hubspot" de la demo con valores por defecto seguros. */
export function configHubspot(demo = {}) {
  const h = demo.hubspot;
  if (!h || typeof h !== 'object') return null;
  const r = h.reglas || {};
  const leer = (Array.isArray(h.leer) && h.leer.length ? h.leer : LEER_DEFECTO).map((x) => (typeof x === 'string' ? { propiedad: x, etiqueta: x } : x)).filter((x) => x?.propiedad);
  const perfil = (Array.isArray(h.perfil) ? h.perfil : []).filter((x) => x?.nombre && /^[a-z_][a-z0-9_]{1,40}$/.test(x.nombre));
  return {
    marcar: h.marcar === true,
    nuevos: h.nuevos !== false,
    listas: (Array.isArray(h.listas) ? h.listas : []).map(String).filter(Boolean),
    filtros: (Array.isArray(h.filtros) ? h.filtros : []).slice(0, 3), // filtros extra de HubSpot para los nuevos
    telefonos: Array.isArray(h.telefonos) && h.telefonos.length ? h.telefonos : ['phone', 'mobilephone'],
    leer, perfil,
    // Nunca se llama a quien tenga uno de estos valores (p. ej. clientas): { "lifecyclestage": ["customer"] }
    excluir: h.excluir && typeof h.excluir === 'object' ? Object.fromEntries(Object.entries(h.excluir).map(([k, v]) => [k, (Array.isArray(v) ? v : [v]).map(String)])) : {},
    pais: h.pais || 'MX',
    saludo_saliente: [h.saludo_saliente || `Hola, ¿hablo con {nombre}? Le habla ${demo.asistente}, asistente virtual de ${demo.negocio}.`, avisoGrabacion(demo)].filter(Boolean).join(' '),
    motivo_saliente: h.motivo_saliente || `dejó sus datos a ${demo.negocio} y le llamamos para darle seguimiento`,
    crear_contactos: h.crear_contactos !== false,
    // Leads basura (datos falsos, broma, spam, vendedores…): "etiquetar" (Agente · lead basura = Sí) o "borrar"
    // (se archiva el contacto en HubSpot; se puede restaurar 90 días). Por defecto solo se etiquetan.
    basura: { accion: h.basura?.accion === 'borrar' ? 'borrar' : 'etiquetar',
      resultados: Array.isArray(h.basura?.resultados) && h.basura.resultados.length ? h.basura.resultados.filter((x) => RESULTADOS.includes(x)) : ['basura'] },
    etapas: h.etapas && typeof h.etapas === 'object' ? h.etapas : {},
    tarea: { resultados: Array.isArray(h.tarea?.resultados) ? h.tarea.resultados : ['interesado', 'cita', 'pidio_humano', 'volver_a_llamar', 'revisar'],
      propietario: h.tarea?.propietario ? String(h.tarea.propietario) : '', horas: Number(h.tarea?.horas) > 0 ? Number(h.tarea.horas) : 2,
      sin_contacto: h.tarea?.sin_contacto === true },
    reglas: {
      zona: r.zona || demo.zona_horaria || 'America/Mexico_City',
      dias: Array.isArray(r.dias) && r.dias.length ? r.dias.map(Number) : [1, 2, 3, 4, 5],
      desde: r.desde || '10:00', hasta: r.hasta || '19:00',
      festivos: Array.isArray(r.festivos) ? r.festivos : [],
      max_intentos: Number(r.max_intentos) > 0 ? Number(r.max_intentos) : 3,
      espera_horas: Array.isArray(r.espera_horas) && r.espera_horas.length ? r.espera_horas.map(Number) : [3, 24],
      volver_horas: Number(r.volver_horas) > 0 ? Number(r.volver_horas) : 24,
      por_dia: Number(r.por_dia) > 0 ? Number(r.por_dia) : 100,
      simultaneas: Number(r.simultaneas) > 0 ? Number(r.simultaneas) : 1,
      antiguedad_max_dias: Number(r.antiguedad_max_dias) > 0 ? Number(r.antiguedad_max_dias) : 14,
      esperar_minutos_nuevo: Number.isFinite(Number(r.esperar_minutos_nuevo)) ? Number(r.esperar_minutos_nuevo) : 2,
    },
  };
}

// ------------------------------------------------------------------ utilidades
/** Teléfono en formato internacional (+52XXXXXXXXXX) o null si no sirve. */
export function normalizarTelefono(valor, pais = 'MX') {
  const crudo = String(valor ?? '').trim();
  if (!crudo) return null;
  let d = crudo.replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = `+${d.slice(2)}`;
  const mas = d.startsWith('+');
  d = d.replace(/\D/g, '');
  if (pais === 'MX') {
    if (d.length === 10) return `+52${d}`;
    if (d.length === 13 && d.startsWith('521')) return `+52${d.slice(3)}`; // formato viejo de celular
    if (d.length === 12 && d.startsWith('52')) return `+${d}`;
  }
  if (d.length === 11 && d.startsWith('1')) return `+${d}`;
  if (mas && d.length >= 8 && d.length <= 15) return `+${d}`;
  return null;
}
const ultimos10 = (tel) => String(tel || '').replace(/\D/g, '').slice(-10);

function partes(ms, zona) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zona, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { dia: { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday], min: (Number(p.hour) % 24) * 60 + Number(p.minute), fecha: `${p.year}-${p.month}-${p.day}` };
}
const minutos = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
/** ¿Se puede llamar en este momento según días, horario y festivos? */
export function enVentana(ms, reglas) {
  const p = partes(ms, reglas.zona);
  return reglas.dias.includes(p.dia) && p.min >= minutos(reglas.desde) && p.min < minutos(reglas.hasta) && !reglas.festivos.includes(p.fecha);
}
/** El primer momento (en cuartos de hora) desde ms en que ya se puede llamar. */
export function siguienteEnVentana(ms, reglas) {
  const paso = 15 * 60 * 1000;
  let t = ms;
  for (let i = 0; i < 21 * 24 * 4; i++) {
    if (enVentana(t, reglas)) return t;
    t = (Math.floor(t / paso) + 1) * paso;
  }
  return ms;
}
export const fechaLocal = (ms, zona) => partes(ms, zona).fecha;

const html = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const limpio = (v) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s && !/^(n\/?a|no aplica|ninguno|desconocido|null|none|undefined)$/i.test(s) ? s : ''; };

// ------------------------------------------------------------------ cliente de HubSpot (con reintentos)
export function clienteHubspot(token, { log = console } = {}) {
  async function pedir(metodo, ruta, cuerpo, intento = 0) {
    let r;
    try {
      r = await hooks.fetch(HS + ruta, { method: metodo, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(15000) });
    } catch (e) {
      if (intento < 3) { await hooks.dormir(1000 * 2 ** intento); return pedir(metodo, ruta, cuerpo, intento + 1); }
      throw new Error(`HubSpot ${metodo} ${ruta.split('?')[0]}: ${e.message}`);
    }
    if ((r.status === 429 || r.status >= 500) && intento < 4) {
      const ra = Number(r.headers?.get?.('retry-after'));
      await hooks.dormir(Math.min(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1000 * 2 ** intento, 10000));
      return pedir(metodo, ruta, cuerpo, intento + 1);
    }
    const texto = await r.text();
    if (!r.ok) {
      const e = new Error(`HubSpot ${metodo} ${ruta.split('?')[0]} ${r.status}: ${texto.replace(/Bearer\s+\S+/g, 'Bearer …').slice(0, 300)}`);
      e.status = r.status;
      throw e;
    }
    return texto ? JSON.parse(texto) : null;
  }
  const props = (cfgH) => [...new Set([...cfgH.leer.map((x) => x.propiedad), ...cfgH.telefonos, ...PROPIEDADES_KUPER.map((p) => p.name),
    'firstname', 'lastname', 'email', 'hubspot_owner_id', 'createdate', ...cfgH.perfil.filter((x) => x.propiedad).map((x) => x.propiedad), ...Object.keys(cfgH.excluir)])];
  return {
    pedir, log, props,
    buscar: (cuerpo) => pedir('POST', '/crm/v3/objects/contacts/search', cuerpo),
    contacto: (id, propiedades) => pedir('GET', `/crm/v3/objects/contacts/${encodeURIComponent(id)}?properties=${encodeURIComponent(propiedades.join(','))}`),
    actualizar: (id, properties) => pedir('PATCH', `/crm/v3/objects/contacts/${encodeURIComponent(id)}`, { properties }),
    crearContacto: (properties) => pedir('POST', '/crm/v3/objects/contacts', { properties }),
    archivar: (id) => pedir('DELETE', `/crm/v3/objects/contacts/${encodeURIComponent(id)}`),
    nota: (contactoId, cuerpoHtml, ms, owner) => pedir('POST', '/crm/v3/objects/notes', {
      properties: { hs_timestamp: new Date(ms).toISOString(), hs_note_body: cuerpoHtml.slice(0, 60000), ...(owner ? { hubspot_owner_id: owner } : {}) },
      associations: [{ to: { id: String(contactoId) }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }] }] }),
    tarea: (contactoId, { asunto, cuerpo, vence, owner, prioridad = 'HIGH' }) => pedir('POST', '/crm/v3/objects/tasks', {
      properties: { hs_timestamp: new Date(vence).toISOString(), hs_task_subject: asunto.slice(0, 250), hs_task_body: cuerpo.slice(0, 60000), hs_task_status: 'NOT_STARTED',
        hs_task_priority: prioridad, hs_task_type: 'CALL', ...(owner ? { hubspot_owner_id: owner } : {}) },
      associations: [{ to: { id: String(contactoId) }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 204 }] }] }),
  };
}

// ------------------------------------------------------------------ lo que se le dice a la asistente
/** Texto con lo que se sabe del lead (variable {{perfil_lead}}). */
export function perfilLead(contacto, cfgH) {
  const p = contacto?.properties || {};
  const lineas = cfgH.leer.map((x) => { const v = limpio(p[x.propiedad]); return v ? `${x.etiqueta}: ${v.slice(0, 300)}` : ''; }).filter(Boolean);
  const llamadas = Number(p.kuper_intentos) || 0;
  if (llamadas) lineas.push(`Llamadas anteriores del agente: ${llamadas}${limpio(p.kuper_resultado_llamada) ? ` (último resultado: ${ETIQUETA_RESULTADO[p.kuper_resultado_llamada] || p.kuper_resultado_llamada})` : ''}`);
  if (limpio(p.kuper_resumen_llamada)) lineas.push(`Resumen de la llamada anterior: ${limpio(p.kuper_resumen_llamada).slice(0, 500)}`);
  return (lineas.join('\n') || 'Sin datos previos.').slice(0, 2500);
}
const primerNombre = (contacto) => limpio(contacto?.properties?.firstname).split(' ')[0] || '';
/** Variables de Retell para una llamada saliente a este contacto. */
export function variablesSalientes(contacto, cfgH) {
  const nombre = primerNombre(contacto);
  return {
    saludo: cfgH.saludo_saliente.replace(/\{nombre\}/g, nombre || 'la persona que dejó sus datos').replace(/\s+/g, ' ').trim(),
    nombre_cliente: [limpio(contacto?.properties?.firstname), limpio(contacto?.properties?.lastname)].filter(Boolean).join(' ') || 'desconocido',
    motivo_llamada: cfgH.motivo_saliente,
    perfil_lead: perfilLead(contacto, cfgH),
    modo_llamada: 'atender',
  };
}

/** Campos extra del análisis de Retell para las demos con HubSpot (retell.mjs los agrega). */
export function camposAnalisisHubspot(demo) {
  const cfgH = configHubspot(demo);
  if (!cfgH) return [];
  return [
    { type: 'enum', name: 'resultado', choices: RESULTADOS.filter((x) => !['no_contesto', 'buzon', 'revisar'].includes(x)),
      description: 'Resultado de la llamada: interesado (quiere avanzar o recibir información), cita (agendó o aceptó un siguiente paso con fecha), volver_a_llamar (pidió que le llamen en otro momento), no_interesa, no_llamar (pidió no volver a ser contactada), pidio_humano (quiere hablar con una persona del equipo), numero_equivocado (no es la persona o no la conoce), basura (lead basura: datos falsos o inventados, broma, nunca dejó sus datos ni conoce la marca, spam, alguien vendiendo algo, o claramente no es el público de la marca).' },
    { type: 'enum', name: 'nivel_interes', choices: ['alto', 'medio', 'bajo'], description: 'Qué tan interesada se mostró la persona: alto, medio o bajo.' },
    { type: 'boolean', name: 'pidio_no_llamar', description: '¿La persona pidió que no la vuelvan a llamar o contactar?' },
    { type: 'string', name: 'volver_a_llamar_cuando', description: 'Si pidió que le llamen en otro momento, cuándo, tal como lo dijo (por ejemplo "el jueves después de las 5"). Vacío si no.' },
    ...cfgH.perfil.map((x) => ({ type: 'string', name: x.nombre, description: String(x.descripcion || x.nombre).slice(0, 500) })),
  ];
}

// ------------------------------------------------------------------ clasificación de una llamada terminada
const SIN_CONTESTAR = /voicemail|no_answer|busy|dial_failed|dial_no_answer|invalid_destination|not_connected|machine|registered_call_timeout/i;
export function clasificar(call) {
  const datos = call.call_analysis?.custom_analysis_data || {};
  const turnos = (call.transcript_object || []).filter((t) => t.role === 'user' && limpio(t.content));
  const motivo = String(call.disconnection_reason || '');
  if (call.call_status !== 'ended' || SIN_CONTESTAR.test(motivo) || !turnos.length) return /voicemail|machine/i.test(motivo) ? 'buzon' : 'no_contesto';
  if (datos.pidio_no_llamar === true || datos.pidio_no_llamar === 'true' || datos.resultado === 'no_llamar') return 'no_llamar';
  if (datos.cita_agendada === true || datos.cita_agendada === 'true') return 'cita';
  return RESULTADOS.includes(datos.resultado) ? datos.resultado : 'revisar';
}

/** Qué propiedades kuper_* quedan después de una llamada, según su resultado y los intentos que lleva. */
export function siguienteEstado({ resultado, intentos, ahora, cfgH }) {
  const r = cfgH.reglas;
  if (resultado === 'no_llamar') return { kuper_estado_llamada: 'no_llamar', kuper_no_llamar: 'true', kuper_proximo_intento: '' };
  if (resultado === 'numero_equivocado') return { kuper_estado_llamada: 'telefono_invalido', kuper_proximo_intento: '' };
  if (resultado === 'basura') return { kuper_estado_llamada: 'terminado', kuper_lead_basura: 'true', kuper_proximo_intento: '' };
  if (resultado === 'no_contesto' || resultado === 'buzon') {
    if (intentos >= r.max_intentos) return { kuper_estado_llamada: 'sin_contacto', kuper_proximo_intento: '' };
    const horas = r.espera_horas[Math.min(Math.max(intentos - 1, 0), r.espera_horas.length - 1)];
    return { kuper_estado_llamada: 'reintentar', kuper_proximo_intento: String(siguienteEnVentana(ahora + horas * 3600e3, r)) };
  }
  if (resultado === 'volver_a_llamar' && intentos < r.max_intentos + 2) {
    return { kuper_estado_llamada: 'reintentar', kuper_proximo_intento: String(siguienteEnVentana(ahora + r.volver_horas * 3600e3, r)) };
  }
  return { kuper_estado_llamada: 'terminado', kuper_proximo_intento: '' };
}

function cuerpoNota({ call, resultado, demo, cfgH }) {
  const datos = call.call_analysis?.custom_analysis_data || {};
  const dur = Math.round((call.duration_ms ?? ((call.end_timestamp || 0) - (call.start_timestamp || 0))) / 1000) || 0;
  const tipo = call.direction === 'outbound' ? 'saliente' : call.call_type === 'web_call' ? 'web (prueba)' : 'entrante';
  const filas = [
    ['Resultado', ETIQUETA_RESULTADO[resultado] || resultado],
    ['Nivel de interés', limpio(datos.nivel_interes)],
    ['Volver a llamar', limpio(datos.volver_a_llamar_cuando)],
    ...cfgH.perfil.map((x) => [x.etiqueta || x.nombre, limpio(datos[x.nombre])]),
    ['Correo que dio', limpio(datos.correo_cliente)],
  ].filter(([, v]) => v);
  const transcripcion = (call.transcript_object || []).filter((t) => (t.role === 'agent' || t.role === 'user') && limpio(t.content))
    .map((t) => `<b>${t.role === 'agent' ? html(demo.asistente) : 'Lead'}:</b> ${html(t.content)}`).join('<br>');
  return [
    `<p><b>📞 Llamada ${tipo} del agente ${html(demo.asistente)} · ${Math.floor(dur / 60)} min ${dur % 60} s</b></p>`,
    filas.length ? `<p>${filas.map(([k, v]) => `<b>${html(k)}:</b> ${html(v)}`).join('<br>')}</p>` : '',
    limpio(call.call_analysis?.call_summary) ? `<p><b>Resumen</b><br>${html(call.call_analysis.call_summary)}</p>` : '',
    transcripcion ? `<p><b>Transcripción</b><br>${transcripcion}</p>` : '',
  ].filter(Boolean).join('').slice(0, 60000);
}

// ------------------------------------------------------------------ estado local
function cargarEstado(archivo) {
  try { const e = JSON.parse(readFileSync(archivo, 'utf8')); return { procesadas: e.procesadas || [], enCurso: e.enCurso || {}, notas: e.notas || {}, tareas: e.tareas || {}, dia: e.dia || '', hoy: e.hoy || 0 }; }
  catch { return { procesadas: [], enCurso: {}, notas: {}, tareas: {}, dia: '', hoy: 0 }; }
}

// ------------------------------------------------------------------ el módulo
export function crearHubspot({ demo, clave, token, retellKey, agenteId, desde = '', prueba = '', archivo, log = console }) {
  const cfgH = configHubspot(demo);
  if (!cfgH) throw new Error(`${clave} no tiene "hubspot"`);
  const hs = clienteHubspot(token, { log });
  const props = hs.props(cfgH);
  const soloNumeros = new Set(String(prueba || '').split(/[,;]+/).map((x) => normalizarTelefono(x, cfgH.pais)).filter(Boolean));
  let estado = cargarEstado(archivo);
  const guardar = () => {
    try {
      estado.procesadas = estado.procesadas.slice(-5000);
      for (const k of Object.keys(estado.notas).slice(0, -5000)) delete estado.notas[k];
      for (const k of Object.keys(estado.tareas).slice(0, -5000)) delete estado.tareas[k];
      mkdirSync(dirname(archivo), { recursive: true }); writeFileSync(archivo, JSON.stringify(estado));
    } catch (e) { log.error(`[hubspot ${clave}] no pude guardar el estado: ${e.message}`); }
  };
  const procesadas = () => new Set(estado.procesadas);
  const retell = async (metodo, ruta, cuerpo) => {
    const r = await hooks.fetch(RETELL + ruta, { method: metodo, headers: { Authorization: `Bearer ${retellKey}`, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const texto = await r.text();
    if (!r.ok) throw new Error(`Retell ${ruta} ${r.status}: ${texto.slice(0, 200)}`);
    return texto ? JSON.parse(texto) : null;
  };
  const telefonoDe = (c) => { for (const p of cfgH.telefonos) { const t = normalizarTelefono(c.properties?.[p], cfgH.pais); if (t) return t; } return null; };
  // Valores de HubSpot de selección múltiple vienen separados por ";".
  const excluido = (c) => Object.entries(cfgH.excluir).some(([k, vs]) => String(c.properties?.[k] ?? '').split(';').some((v) => vs.includes(v.trim())));
  const tieneTelefono = (c) => cfgH.telefonos.some((p) => limpio(c.properties?.[p]));

  // ---------- candidatos
  async function candidatos(ahora) {
    const r = cfgH.reglas, vistos = new Set(), lista = [];
    const agregar = (xs) => { for (const c of xs || []) if (!vistos.has(c.id)) { vistos.add(c.id); lista.push(c); } };
    const buscar = async (filtros, orden = 'ASCENDING', campoOrden = 'createdate') => {
      const grupos = cfgH.telefonos.map((tel) => ({ filters: [...filtros, { propertyName: tel, operator: 'HAS_PROPERTY' }] }));
      const d = await hs.buscar({ filterGroups: grupos, properties: props, sorts: [{ propertyName: campoOrden, direction: orden }], limit: 20 });
      return d?.results || [];
    };
    // 1) Reintentos que ya tocan. 2) Marcados "pendiente" a mano por el equipo. 3) Nuevos (los más recientes primero).
    agregar(await buscar([{ propertyName: 'kuper_estado_llamada', operator: 'EQ', value: 'reintentar' }, { propertyName: 'kuper_proximo_intento', operator: 'LTE', value: String(ahora) }], 'ASCENDING', 'kuper_proximo_intento'));
    agregar(await buscar([{ propertyName: 'kuper_estado_llamada', operator: 'EQ', value: 'pendiente' }]));
    if (cfgH.nuevos) {
      agregar(await buscar([
        { propertyName: 'createdate', operator: 'GTE', value: String(ahora - r.antiguedad_max_dias * 86400e3) },
        { propertyName: 'createdate', operator: 'LTE', value: String(ahora - r.esperar_minutos_nuevo * 60e3) },
        { propertyName: 'kuper_estado_llamada', operator: 'NOT_HAS_PROPERTY' },
        ...cfgH.filtros,
      ], 'DESCENDING'));
    }
    for (const lista_id of cfgH.listas) {
      try {
        const m = await hs.pedir('GET', `/crm/v3/lists/${encodeURIComponent(lista_id)}/memberships?limit=100`);
        const ids = (m?.results || []).map((x) => String(x.recordId)).filter((id) => !vistos.has(id)).slice(0, 100);
        if (ids.length) {
          const b = await hs.pedir('POST', '/crm/v3/objects/contacts/batch/read', { properties: props, inputs: ids.map((id) => ({ id })) });
          agregar((b?.results || []).filter((c) => { const e = c.properties?.kuper_estado_llamada; return !e || e === 'pendiente' || (e === 'reintentar' && Number(c.properties?.kuper_proximo_intento) <= ahora); }));
        }
      } catch (e) { log.error(`[hubspot ${clave}] lista ${lista_id}: ${e.message}`); }
    }
    // Filtros finales en código (por si HubSpot devuelve algo de más).
    return lista.filter((c) => {
      const p = c.properties || {};
      if (p.kuper_no_llamar === 'true' || ['no_llamar', 'llamando', 'terminado', 'sin_contacto', 'telefono_invalido'].includes(p.kuper_estado_llamada)) return false;
      if (estado.enCurso[c.id]) return false;
      if (excluido(c)) return false;
      return tieneTelefono(c);
    });
  }

  // ---------- marcar a un contacto
  async function marcar(contacto, { ahora = hooks.ahora(), forzar = false } = {}) {
    const agente = await agenteId();
    if (!agente) throw new Error(`no encuentro el agente "${demo.nombre_agente}" en Retell`);
    if (!desde) throw new Error(`falta ${variableDesde(clave)} (número de Retell desde el que se llama)`);
    const tel = telefonoDe(contacto);
    const intentos = (Number(contacto.properties?.kuper_intentos) || 0) + 1;
    if (!tel) {
      await hs.actualizar(contacto.id, { kuper_estado_llamada: 'telefono_invalido' });
      log.log(`[hubspot ${clave}] contacto ${contacto.id}: teléfono inválido`);
      return { omitido: 'telefono_invalido' };
    }
    if (soloNumeros.size && !soloNumeros.has(tel)) return { omitido: 'modo_prueba' };
    if (!forzar && (contacto.properties?.kuper_no_llamar === 'true' || excluido(contacto))) return { omitido: 'no_llamar' };
    // Primero se marca en HubSpot: si algo falla después, nunca queda para llamarle dos veces seguidas.
    await hs.actualizar(contacto.id, { kuper_estado_llamada: 'llamando', kuper_intentos: String(intentos), kuper_ultima_llamada: String(ahora) });
    estado.enCurso[contacto.id] = { desde: ahora };
    guardar();
    try {
      const d = await retell('POST', '/v2/create-phone-call', {
        from_number: desde, to_number: tel, override_agent_id: agente,
        retell_llm_dynamic_variables: variablesSalientes(contacto, cfgH),
        metadata: { origen: 'hubspot', demo: clave, hubspot_id: String(contacto.id), intento: String(intentos) },
      });
      estado.enCurso[contacto.id] = { desde: ahora, call_id: d.call_id };
      estado.hoy += 1;
      guardar();
      await hs.actualizar(contacto.id, { kuper_ultima_llamada_id: d.call_id }).catch((e) => log.error(`[hubspot ${clave}] ${e.message}`));
      log.log(`${new Date(ahora).toISOString()} hubspot ${clave}: llamando al contacto ${contacto.id} (intento ${intentos}, ${d.call_id})`);
      return { call_id: d.call_id };
    } catch (e) {
      // No se pudo marcar: cuenta como intento sin contestar y se reprograma.
      delete estado.enCurso[contacto.id];
      guardar();
      await hs.actualizar(contacto.id, siguienteEstado({ resultado: 'no_contesto', intentos, ahora, cfgH })).catch((x) => log.error(`[hubspot ${clave}] ${x.message}`));
      throw e;
    }
  }

  let marcando = false;
  async function turno(ahora = hooks.ahora()) {
    if (!cfgH.marcar) return { motivo: 'apagado' };
    if (marcando) return { motivo: 'ocupado' };
    marcando = true;
    try {
      const r = cfgH.reglas;
      if (!enVentana(ahora, r)) return { motivo: 'fuera_de_horario' };
      const hoy = fechaLocal(ahora, r.zona);
      if (estado.dia !== hoy) { estado.dia = hoy; estado.hoy = 0; guardar(); }
      if (estado.hoy >= r.por_dia) return { motivo: 'tope_diario' };
      // Llamadas que se quedaron "en curso" más de 30 min (se cayó algo): se liberan.
      for (const [id, x] of Object.entries(estado.enCurso)) if (ahora - x.desde > 30 * 60e3) delete estado.enCurso[id];
      const libres = r.simultaneas - Object.keys(estado.enCurso).length;
      if (libres <= 0) return { motivo: 'en_llamada' };
      const lista = await candidatos(ahora);
      if (!lista.length) return { motivo: 'sin_leads' };
      const hechas = [];
      for (const c of lista) {
        if (hechas.length >= libres || estado.hoy >= r.por_dia) break;
        try { const x = await marcar(c, { ahora }); if (x.call_id) hechas.push(x.call_id); }
        catch (e) { log.error(`[hubspot ${clave}] contacto ${c.id}: ${e.message}`); }
      }
      return { llamadas: hechas };
    } catch (e) {
      log.error(`[hubspot ${clave}] ${e.message}`);
      return { error: e.message };
    } finally { marcando = false; }
  }

  // ---------- contacto de una llamada (saliente: por metadata; entrante: por teléfono, o se crea)
  async function buscarPorTelefono(tel) {
    const u = ultimos10(tel);
    if (u.length < 10) return null;
    const grupos = [
      { filters: [{ propertyName: 'hs_searchable_calculated_phone_number', operator: 'EQ', value: u }] },
      { filters: [{ propertyName: 'hs_searchable_calculated_mobile_number', operator: 'EQ', value: u }] },
      ...cfgH.telefonos.slice(0, 3).map((p) => ({ filters: [{ propertyName: p, operator: 'EQ', value: normalizarTelefono(tel, cfgH.pais) || String(tel) }] })),
    ].slice(0, 5);
    const d = await hs.buscar({ filterGroups: grupos, properties: props, sorts: [{ propertyName: 'createdate', direction: 'DESCENDING' }], limit: 5 });
    return (d?.results || []).find((c) => cfgH.telefonos.some((p) => ultimos10(c.properties?.[p]) === u)) || d?.results?.[0] || null;
  }
  async function contactoDeLlamada(call) {
    const id = call.metadata?.hubspot_id;
    if (id) return hs.contacto(id, props);
    const tel = call.direction === 'inbound' ? call.from_number : call.to_number;
    const c = tel ? await buscarPorTelefono(tel) : null;
    if (c || !cfgH.crear_contactos || call.call_type === 'web_call') return c;
    const datos = call.call_analysis?.custom_analysis_data || {};
    const nombre = limpio(datos.nombre_cliente).split(' ');
    const nuevo = { phone: normalizarTelefono(tel, cfgH.pais) || String(tel),
      ...(nombre[0] ? { firstname: nombre[0] } : {}), ...(nombre.length > 1 ? { lastname: nombre.slice(1).join(' ') } : {}),
      ...(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio(datos.correo_cliente)) ? { email: limpio(datos.correo_cliente).toLowerCase() } : {}) };
    try { return await hs.crearContacto(nuevo); }
    catch (e) {
      if (e.status === 409 && nuevo.email) { delete nuevo.email; return hs.crearContacto(nuevo); } // ya existe ese correo
      throw e;
    }
  }

  // ---------- escribir el resultado en HubSpot
  async function registrar(call, ahora = hooks.ahora()) {
    const contacto = await contactoDeLlamada(call);
    if (!contacto) return { sin_contacto: true };
    const p = contacto.properties || {};
    // Si HubSpot ya tiene esta llamada como procesada (se perdió el estado local), no se repite.
    if (p.kuper_ultima_llamada_id === call.call_id && p.kuper_estado_llamada && p.kuper_estado_llamada !== 'llamando' && estado.notas[call.call_id]) return { ya: true };
    const resultado = clasificar(call);
    const datos = call.call_analysis?.custom_analysis_data || {};
    const saliente = call.direction === 'outbound';
    const intentos = saliente ? Math.max(Number(p.kuper_intentos) || 0, Number(call.metadata?.intento) || 0, 1) : Number(p.kuper_intentos) || 0;
    const owner = limpio(p.hubspot_owner_id) || cfgH.tarea.propietario || '';
    const ms = call.start_timestamp || ahora;

    if (!estado.notas[call.call_id]) {
      const n = await hs.nota(contacto.id, cuerpoNota({ call, resultado, demo, cfgH }), ms); // sin dueña: así se ve "via Agente Kuper" y no como escrita por la asesora
      estado.notas[call.call_id] = n?.id || 'ok'; guardar();
    }

    const nuevas = {
      kuper_resultado_llamada: resultado,
      kuper_ultima_llamada: String(ms),
      kuper_ultima_llamada_id: call.call_id,
      ...(limpio(call.call_analysis?.call_summary) ? { kuper_resumen_llamada: limpio(call.call_analysis.call_summary).slice(0, 5000) } : {}),
      ...(['alto', 'medio', 'bajo'].includes(datos.nivel_interes) ? { kuper_nivel_interes: datos.nivel_interes } : {}),
      ...Object.fromEntries(cfgH.perfil.filter((x) => x.propiedad && limpio(datos[x.nombre])).map((x) => [x.propiedad, limpio(datos[x.nombre]).slice(0, 1000)])),
    };
    // Una llamada entrante solo cambia el estado si la persona habló (o pidió no ser llamada).
    if (saliente) Object.assign(nuevas, { kuper_intentos: String(intentos), ...siguienteEstado({ resultado, intentos, ahora, cfgH }) });
    else if (!['no_contesto', 'buzon'].includes(resultado)) Object.assign(nuevas, siguienteEstado({ resultado, intentos, ahora, cfgH }));
    if (!limpio(p.firstname) && limpio(datos.nombre_cliente)) { const n = limpio(datos.nombre_cliente).split(' '); nuevas.firstname = n[0]; if (n.length > 1 && !limpio(p.lastname)) nuevas.lastname = n.slice(1).join(' '); }
    if (!limpio(p.email) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio(datos.correo_cliente))) nuevas.email = limpio(datos.correo_cliente).toLowerCase();
    try { await hs.actualizar(contacto.id, nuevas); }
    catch (e) {
      // Una propiedad del cliente mal escrita o un correo repetido no debe trabar todo: se reintenta solo con lo nuestro.
      if (e.status !== 400 && e.status !== 409) throw e;
      log.error(`[hubspot ${clave}] contacto ${contacto.id}: ${e.message}`);
      const nuestras = Object.fromEntries(Object.entries(nuevas).filter(([k]) => k.startsWith('kuper_')));
      // Si aún no se corre "preparar" (p. ej. falta la opción "Lead basura" o una propiedad del perfil), se guarda lo básico.
      try { await hs.actualizar(contacto.id, nuestras); }
      catch (e2) {
        if (e2.status !== 400) throw e2;
        log.error(`[hubspot ${clave}] contacto ${contacto.id} (corre "preparar"): ${e2.message}`);
        const base = new Set(PROPIEDADES_KUPER.map((x) => x.name));
        await hs.actualizar(contacto.id, Object.fromEntries(Object.entries(nuestras).filter(([k]) => base.has(k) && !(k === 'kuper_resultado_llamada' && nuestras[k] === 'basura') && k !== 'kuper_lead_basura')));
      }
    }

    // Etapa (p. ej. hs_lead_status o lifecyclestage): aparte, porque HubSpot no deja regresar algunas etapas.
    const etapa = cfgH.etapas[resultado];
    if (etapa && typeof etapa === 'object' && Object.keys(etapa).length) {
      try { await hs.actualizar(contacto.id, Object.fromEntries(Object.entries(etapa).map(([k, v]) => [k, String(v)]))); }
      catch (e) { log.error(`[hubspot ${clave}] etapa de ${contacto.id}: ${e.message}`); }
    }

    // Lead basura: se etiqueta (y, si la demo lo pide, se archiva el contacto). Sin tarea para la asesora.
    if (cfgH.basura.resultados.includes(resultado)) {
      if (nuevas.kuper_lead_basura !== 'true') await hs.actualizar(contacto.id, { kuper_lead_basura: 'true' }).catch((e) => log.error(`[hubspot ${clave}] basura ${contacto.id}: ${e.message}`));
      if (cfgH.basura.accion === 'borrar') {
        try { await hs.archivar(contacto.id); log.error(`[hubspot ${clave}] lead basura ${contacto.id} archivado`); return { contacto: contacto.id, resultado, borrado: true }; }
        catch (e) { log.error(`[hubspot ${clave}] no pude archivar ${contacto.id}: ${e.message}`); }
      }
      return { contacto: contacto.id, resultado, estado: nuevas.kuper_estado_llamada || p.kuper_estado_llamada || '', basura: true };
    }

    // Tarea para la asesora.
    const quiereTarea = cfgH.tarea.resultados.includes(resultado) || (cfgH.tarea.sin_contacto && nuevas.kuper_estado_llamada === 'sin_contacto');
    if (quiereTarea && !estado.tareas[call.call_id]) {
      const nombre = [limpio(p.firstname) || limpio(nuevas.firstname), limpio(p.lastname) || limpio(nuevas.lastname)].filter(Boolean).join(' ') || 'lead';
      const asunto = `${ETIQUETA_RESULTADO[resultado] || resultado}: llamar a ${nombre}${limpio(datos.volver_a_llamar_cuando) ? ` (${limpio(datos.volver_a_llamar_cuando)})` : ''}`;
      const cuerpo = [limpio(call.call_analysis?.call_summary), limpio(datos.nivel_interes) ? `Interés: ${limpio(datos.nivel_interes)}.` : '',
        ...cfgH.perfil.map((x) => (limpio(datos[x.nombre]) ? `${x.etiqueta || x.nombre}: ${limpio(datos[x.nombre])}.` : ''))].filter(Boolean).join('\n');
      const vence = siguienteEnVentana(ahora + cfgH.tarea.horas * 3600e3, cfgH.reglas);
      const t = await hs.tarea(contacto.id, { asunto, cuerpo: cuerpo || 'Ver la nota de la llamada.', vence, owner, prioridad: ['cita', 'interesado', 'pidio_humano'].includes(resultado) ? 'HIGH' : 'MEDIUM' });
      estado.tareas[call.call_id] = t?.id || 'ok'; guardar();
    }
    return { contacto: contacto.id, resultado, estado: nuevas.kuper_estado_llamada || p.kuper_estado_llamada || '' };
  }

  let revisando = false;
  const fallas = new Map();
  async function sincronizar(ahora = hooks.ahora()) {
    if (revisando) return { omitido: true };
    revisando = true;
    let hechas = 0;
    try {
      const agente = await agenteId();
      if (!agente) return { motivo: 'sin_agente' };
      const lista = await retell('POST', '/v3/list-calls', {
        filter_criteria: { agent: [{ agent_id: agente }], call_status: { type: 'enum', op: 'in', value: ['ended', 'not_connected', 'error'] },
          start_timestamp: { type: 'number', op: 'ge', value: ahora - 3 * 86400e3 } },
        sort_order: 'descending', limit: 100,
      });
      const ya = procesadas();
      for (const resumen of (lista?.items || []).reverse()) {
        if (ya.has(resumen.call_id)) continue;
        const deHubspot = resumen.metadata?.origen === 'hubspot';
        const porTelefono = resumen.call_type !== 'web_call' && resumen.direction === 'inbound';
        if (!deHubspot && !porTelefono) { estado.procesadas.push(resumen.call_id); guardar(); continue; } // pruebas desde la página
        if (resumen.call_status === 'ended' && !resumen.call_analysis && ahora - (resumen.end_timestamp || ahora) < 10 * 60e3) continue; // aún sin análisis
        try {
          const call = { ...resumen, ...(await retell('GET', `/v2/get-call/${encodeURIComponent(resumen.call_id)}`)) };
          await registrar(call, ahora);
          if (deHubspot) delete estado.enCurso[resumen.metadata.hubspot_id];
          estado.procesadas.push(resumen.call_id); hechas += 1; guardar();
        } catch (e) {
          log.error(`[hubspot ${clave}] llamada ${resumen.call_id}: ${e.message}`);
          // Contacto borrado, o falla 15 veces seguidas: se deja de intentar (queda en el log) para no trabar las demás.
          fallas.set(resumen.call_id, (fallas.get(resumen.call_id) || 0) + 1);
          if ((e.status === 404 && deHubspot) || fallas.get(resumen.call_id) >= 15) {
            estado.procesadas.push(resumen.call_id); fallas.delete(resumen.call_id);
            if (deHubspot) delete estado.enCurso[resumen.metadata.hubspot_id];
            guardar();
          }
        }
      }
      return { procesadas: hechas };
    } catch (e) {
      log.error(`[hubspot ${clave}] ${e.message}`);
      return { error: e.message, procesadas: hechas };
    } finally { revisando = false; }
  }

  /** Para una llamada que está por entrar: lo que se sabe de quien llama (rápido; si tarda, sin datos). */
  async function variablesEntrantes(tel) {
    try {
      const c = await Promise.race([buscarPorTelefono(tel), new Promise((r) => setTimeout(() => r(null), 2500))]);
      if (!c) return null;
      const nombre = [limpio(c.properties?.firstname), limpio(c.properties?.lastname)].filter(Boolean).join(' ');
      return { ...(nombre ? { nombre_cliente: nombre } : {}), perfil_lead: perfilLead(c, cfgH) };
    } catch (e) { log.error(`[hubspot ${clave}] entrante: ${e.message}`); return null; }
  }

  return { cfgH, hs, turno, sincronizar, marcar, registrar, candidatos, variablesEntrantes, buscarPorTelefono, estado: () => estado };
}

/** Arranca marcador y sincronización (cada minuto) para cada demo con "hubspot" y token. */
export function iniciar({ demos, retellKey, agenteDe, dirDatos, env = process.env }) {
  const activos = new Map();
  for (const [clave, demo] of demos) {
    if (!configHubspot(demo)) continue;
    const token = env[variableToken(clave)];
    if (!token) { console.log(`HubSpot ${clave}: falta ${variableToken(clave)} en el .env (no se conecta).`); continue; }
    const m = crearHubspot({ demo, clave, token, retellKey, agenteId: () => agenteDe(demo), desde: env[variableDesde(clave)] || '', prueba: env[variablePrueba(clave)] || '',
      archivo: join(dirDatos, `hubspot-${clave}.json`) });
    activos.set(clave, m);
    const ciclo = async () => { await m.sincronizar(); await m.turno(); };
    setTimeout(ciclo, 8000);
    setInterval(ciclo, 60 * 1000).unref();
    console.log(`HubSpot ${clave}: conectado (marcador ${m.cfgH.marcar ? 'encendido' : 'apagado'}${env[variablePrueba(clave)] ? ', modo prueba' : ''}).`);
  }
  return activos;
}

// ------------------------------------------------------------------ comandos
async function revisar(clave, demo, token) {
  const cfgH = configHubspot(demo);
  const hs = clienteHubspot(token);
  const ok = (t) => console.log(`✔ ${t}`), mal = (t) => console.log(`✖ ${t}`);
  try { const a = await hs.pedir('GET', '/account-info/v3/details'); ok(`Token válido · cuenta ${a.portalId} (${a.timeZone || 'sin zona'})`); }
  catch (e) { mal(`El token no sirve: ${e.message}`); return; }
  let todas = [];
  try { todas = (await hs.pedir('GET', '/crm/v3/properties/contacts')).results || []; ok(`Leer propiedades: ${todas.length}`); }
  catch (e) { mal(`Leer propiedades (crm.schemas.contacts.read): ${e.message}`); }
  const nombres = new Set(todas.map((p) => p.name));
  const faltanKuper = PROPIEDADES_KUPER.filter((p) => !nombres.has(p.name)).map((p) => p.name);
  faltanKuper.length ? mal(`Faltan propiedades del agente: ${faltanKuper.join(', ')} → corre "preparar"`) : ok('Propiedades del agente creadas');
  const usadas = [...cfgH.leer.map((x) => x.propiedad), ...cfgH.perfil.map((x) => x.propiedad).filter(Boolean), ...cfgH.telefonos,
    ...Object.values(cfgH.etapas).flatMap((e) => Object.keys(e || {}))];
  const noExisten = [...new Set(usadas)].filter((n) => todas.length && !nombres.has(n));
  noExisten.length ? mal(`La demo usa propiedades que no existen en su HubSpot: ${noExisten.join(', ')}`) : ok('Las propiedades de la demo existen');
  const propias = todas.filter((p) => !p.hubspotDefined && !p.name.startsWith('kuper_'));
  if (propias.length) console.log(`\nPropiedades propias de ${demo.negocio} (nombre interno · etiqueta · tipo):\n${propias.map((p) => `  ${p.name} · ${p.label} · ${p.type}${p.options?.length ? ` [${p.options.slice(0, 8).map((o) => o.value).join(', ')}${p.options.length > 8 ? ', …' : ''}]` : ''}`).join('\n')}`);
  for (const n of ['lifecyclestage', 'hs_lead_status']) { const p = todas.find((x) => x.name === n); if (p?.options?.length) console.log(`\n${n}: ${p.options.map((o) => `${o.value} (${o.label})`).join(', ')}`); }
  try { const o = await hs.pedir('GET', '/crm/v3/owners?limit=100'); ok(`Asesoras/usuarios: ${(o.results || []).map((x) => `${[x.firstName, x.lastName].filter(Boolean).join(' ') || 'sin nombre'} (${x.id})`).join(', ') || 'ninguno'}`); }
  catch (e) { mal(`Leer usuarios (crm.objects.owners.read): ${e.message}`); }
  try { const l = await hs.pedir('POST', '/crm/v3/lists/search', { query: '', count: 100, offset: 0 }); ok(`Listas: ${(l.lists || []).filter((x) => x.objectTypeId === '0-1').map((x) => `${x.name} (${x.listId})`).join(' · ') || 'ninguna'}`); }
  catch (e) { mal(`Leer listas (crm.lists.read; opcional): ${e.message}`); }
  try {
    const ahora = Date.now();
    const d = await hs.buscar({ filterGroups: cfgH.telefonos.map((t) => ({ filters: [{ propertyName: 'createdate', operator: 'GTE', value: String(ahora - cfgH.reglas.antiguedad_max_dias * 86400e3) }, { propertyName: t, operator: 'HAS_PROPERTY' }] })), limit: 1 });
    ok(`Leads con teléfono creados en los últimos ${cfgH.reglas.antiguedad_max_dias} días: ${d.total}`);
  } catch (e) { mal(`Buscar contactos (crm.objects.contacts.read): ${e.message}`); }
  console.log('\nNotas y tareas: se prueban con "llamar" a un contacto de prueba (HubSpot no deja revisarlas sin escribir).');
}

async function preparar(token, cfgH = null) {
  const hs = clienteHubspot(token);
  try { await hs.pedir('GET', `/crm/v3/properties/contacts/groups/${GRUPO.name}`); console.log(`✔ Grupo "${GRUPO.label}" ya existe`); }
  catch (e) { if (e.status !== 404) throw e; await hs.pedir('POST', '/crm/v3/properties/contacts/groups', { ...GRUPO, displayOrder: -1 }); console.log(`✔ Grupo "${GRUPO.label}" creado`); }
  // Lo que la asistente averigua (perfil con "propiedad": "kuper_…"): una propiedad de texto por dato, para verlo en columnas.
  const delPerfil = (cfgH?.perfil || []).filter((x) => /^kuper_[a-z0-9_]{2,60}$/.test(String(x.propiedad || '')))
    .map((x) => ({ name: x.propiedad, label: `Agente · ${x.etiqueta || x.nombre}`.slice(0, 100), type: 'string', fieldType: 'textarea' }));
  for (const p of [...PROPIEDADES_KUPER, ...delPerfil]) {
    let actual = null;
    try { actual = await hs.pedir('GET', `/crm/v3/properties/contacts/${p.name}`); }
    catch (e) { if (e.status !== 404) throw e; }
    if (!actual) { await hs.pedir('POST', '/crm/v3/properties/contacts', { ...p, groupName: GRUPO.name }); console.log(`✔ ${p.name} creada`); continue; }
    // Opciones nuevas (p. ej. "Lead basura" en el resultado): se agregan sin quitar las que ya había.
    const faltan = (p.options || []).filter((o) => !(actual.options || []).some((x) => x.value === o.value));
    if (faltan.length) { await hs.pedir('PATCH', `/crm/v3/properties/contacts/${p.name}`, { options: [...(actual.options || []), ...faltan] }); console.log(`✔ ${p.name}: opciones agregadas (${faltan.map((o) => o.label).join(', ')})`); }
    else console.log(`· ${p.name} ya existe`);
  }
}

async function main() {
  const [comando, clave, id] = process.argv.slice(2);
  const aqui = dirname(fileURLToPath(import.meta.url));
  const ruta = resolve(aqui, 'demos', `${clave || ''}.json`);
  if (!comando || !clave || !existsSync(ruta)) { console.error('Uso: node --env-file=.env hubspot.mjs revisar|preparar|simular|llamar <demo> [contacto]'); process.exit(1); }
  const demo = JSON.parse(readFileSync(ruta, 'utf8'));
  const cfgH = configHubspot(demo);
  if (!cfgH) { console.error(`La demo ${clave} no tiene "hubspot".`); process.exit(1); }
  const token = process.env[variableToken(clave)];
  if (!token) { console.error(`Falta ${variableToken(clave)} en el .env.`); process.exit(1); }
  if (comando === 'revisar') return revisar(clave, demo, token);
  if (comando === 'preparar') return preparar(token, cfgH);
  if (!id) { console.error('Falta el ID del contacto de HubSpot.'); process.exit(1); }
  const { agentePorNombre } = await import('./agentes.mjs');
  const m = crearHubspot({ demo, clave, token, retellKey: process.env.RETELL_API_KEY, desde: process.env[variableDesde(clave)] || '', prueba: process.env[variablePrueba(clave)] || '',
    agenteId: async () => (await agentePorNombre(process.env.RETELL_API_KEY, demo.nombre_agente))?.agent_id, archivo: join(process.env.LLAMADAS_DATOS || join(aqui, 'datos'), `hubspot-${clave}.json`) });
  const c = await m.hs.contacto(id, m.hs.props(cfgH));
  if (comando === 'simular') { console.log(JSON.stringify(variablesSalientes(c, cfgH), null, 2)); return; }
  if (comando === 'llamar') { console.log(await m.marcar(c, { forzar: false })); return; }
  console.error(`Comando desconocido: ${comando}`); process.exit(1);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
