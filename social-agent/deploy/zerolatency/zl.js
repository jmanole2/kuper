// Zero Latency CDMX: horarios, lugares y precio EN VIVO de su página de reservas (solo lectura, la misma consulta pública
// que hace booking.zerolatencyvr.com) y el link para reservar. Aquí no se aparta ni se cobra nada.
import { cfg } from './config.js';
import { now, tzParts } from './time.js';

const SITIO = 282, BASE = 'https://booking.zerolatencyvr.com', CACHE = 5 * 60_000, MAX_CACHE = 4;
export const LINK = `${BASE}/es/book-now/cdmx`;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
// Cómo se llaman los paquetes por tiempo en su sistema → como los entiende un cliente.
const NOMBRES = { 'starter experience': '15 minutos (1 juego)', 'explorer experience': '30 minutos (1 juego de 30 o 2 de 15)', 'adventurer experience': '45 minutos (1 juego de 30 + 1 de 15)', 'challenger experience': '60 minutos (2 juegos de 30)' };
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
const p2 = (n) => String(n).padStart(2, '0');
let fetchImpl = (...a) => fetch(...a);
const cache = new Map();
export const setZlFetch = (fn) => { fetchImpl = fn; cache.clear(); }; // pruebas

const nombreEs = (p) => { const l = p?.languageData || []; const n = (l.find((x) => /^es/i.test(x.locale)) || l.find((x) => /^en/i.test(x.locale)) || {}).name || p?.alias || ''; return NOMBRES[norm(n)] || n; };
/** Del JSON enorme de su sistema, solo lo que hace falta. */
export function resumir(json) {
  return (Array.isArray(json) ? json : []).filter((x) => !x.isPrivate && !x.isHidden && x.package && !/halloween/i.test(x.package.alias || '')).map((x) => ({
    juego: nombreEs(x.package), minutos: x.duration, hora: String(x.startTime || '').slice(11, 16), lugares: Number(x.remainingSlots) || 0, // la hora ya viene en hora local, aunque diga "Z"
    precio: (x.package.packageTierPrices || []).find((t) => t.priceTierType?.priceTierTypeId === x.priceTierTypeId)?.price?.total ?? null,
  })).filter((x) => x.juego && /^\d\d:\d\d$/.test(x.hora));
}
async function sesiones(fecha) {
  const c = cache.get(fecha);
  if (c && Date.now() - c.t < CACHE) return c.v;
  const v = (async () => {
    const r = await fetchImpl(`${BASE}/sessions/${SITIO}/${fecha}/?experienceId=&players=1&packageTypeId=1&priceCode=`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`reservas respondió ${r.status}`);
    const j = await r.json(); if (!Array.isArray(j)) throw new Error('respuesta inesperada de reservas');
    return resumir(j);
  })();
  cache.set(fecha, { t: Date.now(), v });
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  v.catch(() => cache.delete(fecha));
  return v;
}

export async function horariosZL({ fecha, personas, experiencia = '', hora = '' } = {}, t = now()) {
  const p = tzParts(t, cfg.timezone), hoy = `${p.y}-${p2(p.m)}-${p2(p.d)}`, ahora = `${p2(p.H)}:${p2(p.M)}`;
  const d = new Date(`${fecha}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha || '')) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== fecha) return { ok: false, error: 'fecha_invalida', nota: 'Pregunta qué día quiere venir (fecha en YYYY-MM-DD).' };
  if (fecha < hoy) return { ok: false, error: 'fecha_pasada', nota: `Hoy es ${hoy}. Confirma el día con la persona.` };
  const dia = DIAS[d.getUTCDay()], n = Math.max(1, Math.round(Number(personas) || 1));
  if (dia === 'lunes') return { ok: true, dia, abierto: false, nota: 'Los lunes está cerrado. Ofrece otro día.' };
  if (n > 8) return { ok: true, dia, nota: 'Caben hasta 8 por sesión. Más de 8 van en turnos y tienen 20 % de descuento en la arena (precios en tu información): dales el precio, toma día, hora, cuántos son y edades, y pásalo con escalar_humano.' };
  let s;
  try { s = await sesiones(fecha); } catch (e) { console.error('[reservas ZL]', e.message); return { ok: false, error: 'sin_consulta', nota: 'No se pudo consultar ahora. No digas que hay ni que no hay lugar: manda el link con enviar_link_reserva para que vea los horarios ahí.' }; }
  if (!s.length) return { ok: true, dia, abierto: null, nota: 'Ese día no tiene horarios publicados en línea. NO digas que está lleno ni cerrado: di que ese día todavía no aparece para reservar en línea, ofrece otro día y, si solo puede ese, pásalo con escalar_humano.' };
  const libres = s.filter((x) => x.lugares >= n && (fecha > hoy || x.hora > ahora));
  if (!libres.length) return { ok: true, dia, nota: `Ya no quedan horarios para ${n} ese día. Ofrece otro día.` };
  const juegos = [...new Set(libres.map((x) => x.juego))], q = norm(experiencia);
  let sel = libres;
  if (q) {
    const pal = q.split(' ').filter((w) => w.length > 1 || /\d/.test(w)), exacto = juegos.filter((j) => norm(j) === q), con = juegos.filter((j) => pal.every((w) => norm(j).split(' ').includes(w)));
    const van = exacto.length ? exacto : con;
    if (!van.length) return { ok: true, dia, encontrada: false, opciones_ese_dia: juegos, nota: 'Ese juego no aparece ese día con ese nombre. Ofrece uno de opciones_ese_dia.' };
    sel = libres.filter((x) => van.includes(x.juego));
  }
  const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3)), quiere = /^\d{1,2}:\d{2}$/.test(hora) ? min(hora.padStart(5, '0')) : null;
  const opciones = [...new Set(sel.map((x) => x.juego))].map((j) => {
    const l = sel.filter((x) => x.juego === j).sort((a, b) => a.hora.localeCompare(b.hora)), precios = [...new Set(l.map((x) => x.precio).filter((x) => x > 0))];
    const cerca = quiere == null ? [] : [...l].sort((a, b) => Math.abs(min(a.hora) - quiere) - Math.abs(min(b.hora) - quiere)).slice(0, 3).map((x) => x.hora).sort();
    return { juego: j, minutos: l[0].minutos, precio_por_persona: precios.length === 1 ? precios[0] : null, primer_horario: l[0].hora, ultimo_horario: l.at(-1).hora, ...(quiere == null ? { ejemplos: [l[0], l[Math.floor(l.length / 2)], l.at(-1)].map((x) => x.hora) } : { mas_cercanos: [...new Set(cerca)] }) };
  });
  return { ok: true, dia, fecha, personas: n, opciones: opciones.slice(0, 20),
    nota: 'Precio por persona SIN descuento de grupo (los de grupo están en tu información). Ofrece 2 o 3 horarios, no todos. Todavía NO está apartado: se reserva y se paga en el link (enviar_link_reserva).' };
}
