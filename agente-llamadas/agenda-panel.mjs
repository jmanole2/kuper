// Agenda de Google Calendar durante la llamada, a través del panel del cliente (Citas del panel).
// La demo lo pide con "agenda_panel": true y "panel_slug"; el .env necesita PANEL_URL y PANEL_KEY_<SLUG>.
// El calendario se conecta en el panel: se comparte con la cuenta de servicio y se pone su calendar_id en "agenda".
//   ver_horarios_calendario  -> GET  /api/:slug/disponibilidad?dias=N   (horarios libres según el calendario)
//   agendar_llamada          -> POST /api/:slug/citas                    (crea el evento; 409 si ya se ocupó)

export const hooks = { fetch: (...a) => fetch(...a), ahora: () => Date.now() }; // pruebas

const SIN_AGENDA = 'No tengo acceso a la agenda en este momento. No inventes horarios: toma el día y la hora que prefiere y dile que una asesora le confirma por WhatsApp.';
const correoValido = (c) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c || '').trim());

/** Herramientas de Retell para la demo (nombres propios, para no chocar con las de Cal.com). */
export function herramientasAgenda({ base, token, demo, tipo = 'una llamada con una asesora' }) {
  const comun = { type: 'custom', method: 'POST', headers: { Authorization: `Bearer ${token}` }, timeout_ms: 15000, speak_during_execution: true, speak_after_execution: true, execution_message_type: 'static_text' };
  const url = (accion) => `${base}/funciones/agenda?demo=${encodeURIComponent(demo)}&accion=${accion}`;
  return [
    { ...comun, name: 'ver_horarios_calendario', url: url('ver'), execution_message_description: 'Déjame ver la agenda.',
      description: `Consulta en el calendario los horarios libres para ${tipo}. Úsala SIEMPRE antes de ofrecer horarios; nunca inventes horarios.`,
      parameters: { type: 'object', properties: { desde: { type: 'string', description: 'Día desde el que buscar (AAAA-MM-DD), si la persona pidió una fecha. Vacío = desde hoy.' } } } },
    { ...comun, name: 'agendar_llamada', url: url('agendar'), execution_message_description: 'Perfecto, te la agendo.',
      description: `Agenda ${tipo} en uno de los horarios que devolvió ver_horarios_calendario, cuando la persona ya eligió.`,
      parameters: { type: 'object', required: ['fecha_hora', 'nombre'], properties: {
        fecha_hora: { type: 'string', description: 'Inicio exacto tal como lo devolvió ver_horarios_calendario (el valor entre paréntesis).' },
        nombre: { type: 'string', description: 'Nombre completo de la persona.' },
        correo: { type: 'string', description: 'Correo de la persona, si ya lo tenemos o lo dio (confirmado).' },
        tema: { type: 'string', description: 'De qué quiere hablar o qué le interesa, en una frase.' } } } },
  ];
}

export function crearAgendaPanel({ panelUrl, llaveDe, log = console }) {
  const base = String(panelUrl || '').replace(/\/+$/, '');
  const api = async (demo, metodo, ruta, cuerpo) => {
    const key = demo?.panel_slug && llaveDe(demo.panel_slug);
    if (!base || !key) return null;
    const r = await hooks.fetch(`${base}/api/${encodeURIComponent(demo.panel_slug)}/${ruta}`, {
      method: metodo, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(12000) });
    return { status: r.status, ok: r.ok, datos: await r.json().catch(() => ({})) };
  };
  const tz = (demo) => demo.zona_horaria || 'America/Mexico_City';
  const cuando = (demo, iso) => new Intl.DateTimeFormat('es-MX', { timeZone: tz(demo), weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  const dia = (demo, iso) => new Intl.DateTimeFormat('en-CA', { timeZone: tz(demo), year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  // Pocos horarios por día y pocos días, para que la voz no lea una lista enorme.
  const resumir = (demo, horarios, desde) => {
    const porDia = {};
    for (const h of horarios) {
      if (desde && dia(demo, h.inicio) < desde) continue;
      const k = dia(demo, h.inicio);
      (porDia[k] ||= []).length < 4 && porDia[k].push(h.inicio);
    }
    return Object.values(porDia).slice(0, 3).flat();
  };
  const lista = (demo, xs) => xs.map((x) => `${cuando(demo, x)} (${x})`).join('; ');

  async function ver(demo, { desde } = {}) {
    try {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(String(desde || '')) ? String(desde) : '';
      const r = await api(demo, 'GET', `disponibilidad?dias=${d ? 21 : 7}`);
      if (!r) return SIN_AGENDA;
      if (!r.ok) { log.error(`[agenda ${demo.panel_slug}] disponibilidad ${r.status}: ${r.datos?.error || ''}`); return SIN_AGENDA; }
      const xs = resumir(demo, (r.datos.horarios || []).filter((h) => new Date(h.inicio) > hooks.ahora()), d);
      if (!xs.length) return 'No hay horarios libres en esos días. Ofrece buscar otro día, o toma el día y la hora que prefiere y dile que una asesora le confirma por WhatsApp.';
      return `Horarios libres (al agendar usa el valor exacto entre paréntesis; ofrece solo dos o tres): ${lista(demo, xs)}.`;
    } catch (e) { log.error(`[agenda ${demo?.panel_slug}] ${e.message}`); return SIN_AGENDA; }
  }

  async function agendar(demo, { fecha_hora, nombre, correo, tema } = {}, call = {}) {
    const inicio = new Date(fecha_hora);
    if (Number.isNaN(inicio.getTime()) || inicio <= hooks.ahora()) return 'Ese horario no es válido. Vuelve a consultar ver_horarios_calendario.';
    if (!String(nombre || '').trim()) return 'Falta el nombre de la persona: pregúntaselo y vuelve a intentar.';
    const telefono = call.direction === 'outbound' ? call.to_number : call.from_number;
    const motivo = [String(tema || '').trim().slice(0, 300), correoValido(correo) ? `Correo: ${String(correo).trim().toLowerCase()}` : '', 'Agendada por teléfono con la asistente virtual'].filter(Boolean).join(' · ');
    try {
      const r = await api(demo, 'POST', 'citas', { inicio: inicio.toISOString(), nombre: String(nombre).trim().slice(0, 80), telefono: telefono || undefined, motivo, origen: 'llamada' });
      if (!r) return SIN_AGENDA;
      if (r.status === 409) {
        const alt = (r.datos.alternativas || []).map((h) => h.inicio).filter(Boolean).slice(0, 3);
        return alt.length ? `Ese horario ya se ocupó. Ofrece alguno de estos: ${lista(demo, alt)}.` : 'Ese horario ya se ocupó. Consulta ver_horarios_calendario otra vez y ofrece otro.';
      }
      if (!r.ok) { log.error(`[agenda ${demo.panel_slug}] citas ${r.status}: ${r.datos?.error || ''}`); return SIN_AGENDA; }
      return `Listo: quedó agendada para el ${cuando(demo, inicio.toISOString())}; confírmale el día y la hora en voz alta.`;
    } catch (e) { log.error(`[agenda ${demo?.panel_slug}] ${e.message}`); return SIN_AGENDA; }
  }
  return { ver, agendar };
}
