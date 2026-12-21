// Salas de juntas por hora (p. ej. Inhouse: una sala por sede, cada una con su Google Calendar).
// Las reservan la página pública /salas/<slug> (se puede poner en la web del cliente como popup), el agente de
// WhatsApp y el de llamadas (API). Google Calendar es la fuente de verdad: se revisa justo antes de crear el evento,
// una reserva a la vez por sala. Mientras no haya pago en línea, la reserva entra como "POR CONFIRMAR" y se avisa al
// equipo para que mande el link de pago.
//
// client.config.salas = { activo, horario: { lun: ['08:00','19:00'], … }, min_horas, max_horas, anticipacion_horas,
//   titulo, nota_pago, dominios: ['https://inhousework.mx'], espacios: [{ id, sede, nombre, calendar_id, capacidad, precio_hora, direccion,
//   descripcion, servicios: ['Café, té y agua', …], nota: 'Estacionamiento no incluido.', google: '5.0', maps: 'https://maps.app.goo.gl/…', fotos: ['https://…jpg'] }] }
import { config } from './config.js';
import { busy, insertEvent } from './agenda/index.js';
import { zonedToUtc, localDate, addDays } from './schedule.js';

export const hooks = {}; // pruebas: { busy, insert }
const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
export const SALAS_DEFAULT = {
  activo: false,
  horario: { lun: ['08:00', '19:00'], mar: ['08:00', '19:00'], mie: ['08:00', '19:00'], jue: ['08:00', '19:00'], vie: ['08:00', '19:00'], sab: ['08:00', '19:00'] },
  min_horas: 1, max_horas: 8, anticipacion_horas: 24, paso_min: 60,
  titulo: 'POR CONFIRMAR · EXTERNO · {nombre} · {personas} pax',
  nota_pago: 'Tu reserva queda apartada y te mandamos por WhatsApp el link de pago. Se paga a más tardar 24 horas antes; si no, el horario se libera.',
  dominios: [], espacios: [],
};
export function cfgSalas(client) {
  const c = { ...SALAS_DEFAULT, ...(client?.config?.salas || {}) };
  c.espacios = (Array.isArray(c.espacios) ? c.espacios : []).filter((e) => e?.id && e?.calendar_id)
    .map((e) => ({ capacidad: 0, precio_hora: 0, ...e, id: String(e.id), sede: String(e.sede || e.nombre || e.id), nombre: String(e.nombre || `Sala de juntas ${e.sede || e.id}`) }));
  return c;
}
export const activas = (client) => { const c = cfgSalas(client); return c.activo && c.espacios.length ? c : null; };
export const espacio = (client, id) => {
  const k = String(id || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return cfgSalas(client).espacios.find((e) => e.id === id || [e.id, e.sede, e.nombre].some((x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === k)) || null;
};
export class Ocupado extends Error {}

const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const horasValidas = (c, h) => { const n = Math.round(Number(h) || c.min_horas); return Math.min(Math.max(n, c.min_horas), c.max_horas); };

/** Inicios posibles de un día (sin mirar el calendario): el bloque completo debe caber en el horario y con anticipación. */
function candidatos(c, fecha, horas, now) {
  const h = c.horario[DIAS[new Date(`${fecha}T12:00:00Z`).getUTCDay()]];
  if (!h) return [];
  const out = [], dur = horas * 60, primero = now.getTime() + c.anticipacion_horas * 3600_000;
  for (let m = toMin(h[0]); m + dur <= toMin(h[1]); m += c.paso_min) {
    const start = new Date(zonedToUtc(fecha, hhmm(m), config.timezone)).getTime();
    if (start >= primero) out.push({ start, end: start + dur * 60_000 });
  }
  return out;
}
const choca = (s, ocupado) => ocupado.some(([a, b]) => a < s.end && b > s.start);

/** Horarios libres de una sala: [{ fecha: 'AAAA-MM-DD', horarios: [ISO, …] }] desde `desde` (o hoy) por `dias` días. */
export async function disponibilidad(client, { espacio: id, horas, desde = '', dias = 14, now = new Date(), busyFn = hooks.busy || busy } = {}) {
  const c = cfgSalas(client), e = espacio(client, id);
  if (!e) throw new Error('Esa sala no existe.');
  const h = horasValidas(c, horas), hoy = localDate(now, config.timezone);
  const ini = /^\d{4}-\d{2}-\d{2}$/.test(desde) && desde > hoy ? desde : hoy;
  const fechas = Array.from({ length: Math.min(Math.max(Number(dias) || 1, 1), 60) }, (_, i) => addDays(ini, i));
  const cands = fechas.map((f) => ({ fecha: f, slots: candidatos(c, f, h, now) }));
  const todos = cands.flatMap((x) => x.slots);
  if (!todos.length) return { espacio: e, horas: h, dias: [] };
  const ocupado = await busyFn(e.calendar_id, new Date(todos[0].start - 3600_000).toISOString(), new Date(todos.at(-1).end + 3600_000).toISOString());
  return { espacio: e, horas: h, dias: cands.map((x) => ({ fecha: x.fecha, horarios: x.slots.filter((s) => !choca(s, ocupado)).map((s) => new Date(s.start).toISOString()) })).filter((x) => x.horarios.length) };
}

const locks = new Map();
const conCandado = (k, fn) => { const prev = locks.get(k) || Promise.resolve(); const run = prev.then(fn, fn); locks.set(k, run.catch(() => {})); return run; };
export const total = (e, horas) => (Number(e.precio_hora) > 0 ? Number(e.precio_hora) * horas : null);

/** Reserva: { espacio, inicio (ISO), horas, nombre, telefono, correo, empresa, personas, origen }. Lanza Ocupado si ya no está libre. */
export function reservar(client, d = {}, { now = new Date(), busyFn = hooks.busy || busy, insertFn = hooks.insert || insertEvent } = {}) {
  const c = cfgSalas(client), e = espacio(client, d.espacio);
  if (!e) return Promise.reject(new Error('Esa sala no existe.'));
  return conCandado(`sala-${client.id}-${e.id}`, async () => {
    const h = horasValidas(c, d.horas), start = new Date(d.inicio).getTime();
    if (!Number.isFinite(start)) throw new Error('Fecha de inicio no válida.');
    const nombre = String(d.nombre || '').trim().slice(0, 80), personas = Math.round(Number(d.personas) || 0);
    if (!nombre) throw new Error('Falta el nombre.');
    if (e.capacidad && personas > e.capacidad) throw new Ocupado(`La sala de ${e.sede} es para máximo ${e.capacidad} personas.`);
    const fecha = localDate(new Date(start), config.timezone);
    const slot = candidatos(c, fecha, h, now).find((s) => s.start === start);
    if (!slot) throw new Ocupado('Ese horario está fuera del horario de la sala o con menos anticipación de la permitida.');
    const ocupado = await busyFn(e.calendar_id, new Date(start - 3600_000).toISOString(), new Date(slot.end + 3600_000).toISOString());
    if (choca(slot, ocupado)) throw new Ocupado('Ese horario se acaba de ocupar.');
    const t = total(e, h), tel = String(d.telefono || '').trim(), correo = String(d.correo || '').trim().toLowerCase();
    const ev = {
      summary: c.titulo.replace('{nombre}', nombre).replace('{personas}', personas || '?').replace('{sede}', e.sede).slice(0, 200),
      description: [`Sala de juntas ${e.sede} · ${h} ${h === 1 ? 'hora' : 'horas'}${personas ? ` · ${personas} personas` : ''}`,
        d.empresa && `Empresa: ${String(d.empresa).slice(0, 120)}`, tel && `WhatsApp: ${tel}`, correo && `Correo: ${correo}`,
        t ? `Total: $${t.toLocaleString('es-MX')} (IVA incluido${new Date(start).getUTCDay() === 6 ? ', más recargo de sábado' : ''})` : '',
        'PENDIENTE DE PAGO: mandar link de pago. Cuando paguen, quita "POR CONFIRMAR" del título.',
        `Reservada desde ${({ web: 'la página', whatsapp: 'WhatsApp', llamada: 'una llamada' })[d.origen] || 'el agente'} (Kuper).`].filter(Boolean).join('\n'),
      ...(e.direccion ? { location: e.direccion } : {}),
      start: { dateTime: new Date(slot.start).toISOString(), timeZone: config.timezone },
      end: { dateTime: new Date(slot.end).toISOString(), timeZone: config.timezone },
      extendedProperties: { private: { kuper: '1', tipo: 'sala', telefono: tel, nombre } },
    };
    const creado = await insertFn(e.calendar_id, ev);
    return { id: creado.id, inicio: ev.start.dateTime, fin: ev.end.dateTime, horas: h, espacio: e, total: t, personas };
  });
}

const fmt = (iso, o) => new Intl.DateTimeFormat('es-MX', { timeZone: config.timezone, ...o }).format(new Date(iso));
export const fmtCuando = (iso) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

/** Ficha de una sala para mandarla por WhatsApp (como la tarjeta de la web) y sus fotos. */
export function ficha(client, id) {
  const c = cfgSalas(client), e = espacio(client, id);
  if (!e) return null;
  const precio = e.precio_hora ? `MX$${Number(e.precio_hora).toLocaleString('es-MX')} la hora (IVA incluido)` : '';
  const texto = [
    `*${String(e.sede).toUpperCase()} · Sala de juntas para ${e.capacidad || '?'} personas*`,
    [precio, e.google ? `⭐ ${e.google} en Google` : ''].filter(Boolean).join(' · '),
    e.descripcion ? `\n${e.descripcion}` : '',
    Array.isArray(e.servicios) && e.servicios.length ? `\n*Incluye:*\n${e.servicios.map((s) => `• ${s}`).join('\n')}` : '',
    e.nota ? `\n${e.nota}` : '',
    e.direccion ? `\n📍 ${e.direccion}${e.maps ? `\n${e.maps}` : ''}` : '',
    `\nSe reserva desde ${c.min_horas} ${c.min_horas === 1 ? 'hora' : 'horas'}, con ${c.anticipacion_horas} horas de anticipación.`,
  ].filter(Boolean).join('\n');
  return { id: e.id, sede: e.sede, capacidad: e.capacidad, precio_hora: e.precio_hora, texto, fotos: (Array.isArray(e.fotos) ? e.fotos : []).filter((u) => /^https:\/\//.test(String(u))).slice(0, 6) };
}

/** Texto para los agentes (WhatsApp y llamadas): las salas y cómo se reservan. */
export function bloqueAgente(client) {
  const c = activas(client);
  if (!c) return '';
  return [`Salas de juntas que se pueden reservar (mínimo ${c.min_horas} hora, con ${c.anticipacion_horas} horas de anticipación):`,
    ...c.espacios.map((e) => `- ${e.sede}: hasta ${e.capacidad || '?'} personas${e.precio_hora ? `, $${e.precio_hora} la hora IVA incluido` : ''} (sala "${e.id}")`),
    `Para reservar: primero pregunta la sede y manda su ficha (con fotos); luego pregunta día, cuántas horas y cuántas personas; consulta los horarios libres; pide nombre (y correo si lo quiere dar) y reserva. ${c.nota_pago}`].join('\n');
}
