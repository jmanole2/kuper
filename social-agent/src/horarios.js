// Mejor horario, día y formato para publicar, calculado con números (no lo opina la IA).
// Cada post se compara con lo normal de SU cuenta: así una cuenta grande no tapa a las chicas.
import { config } from './config.js';
import * as db from './db.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const FORMATO = { REEL: 'Reels', VIDEO: 'Videos', CAROUSEL_ALBUM: 'Carruseles', IMAGE: 'Imágenes' };
const media = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const mediana = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const local = (iso, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), hora: Number(p.hour) };
};
export const hh = (h) => `${String(h).padStart(2, '0')}:00`;

/** Posts propios que el panel ha ido guardando cada día en Métricas (sin repetir). */
export function propios(clientId) {
  try {
    const m = new Map();
    for (const r of db.getDb().prepare("SELECT detalle_json FROM metricas WHERE client_id = ? AND red = 'instagram' ORDER BY fecha").all(clientId)) {
      for (const p of JSON.parse(r.detalle_json || '{}').posts || []) m.set(p.id, { tipo: p.tipo, fecha: p.fecha, likes: p.likes, comentarios: p.comentarios, permalink: p.link });
    }
    return [...m.values()];
  } catch { return []; } // todavía no hay tabla de métricas
}

/**
 * cuentas: [{ cuenta, posts_recientes: [{ fecha, tipo, likes, comentarios }] }] · mios: posts propios (pesan doble desde 8).
 * Devuelve { horas, dias, formatos, posts, cuentas, propios } con "veces": 1.4 = 40% más interacción de lo normal.
 */
export function calcular(cuentas = [], mios = [], tz = config.timezone) {
  const filas = [];
  const usar = (nombre, posts, peso) => {
    // Lo de las últimas 24 h todavía está juntando interacción: no se compara.
    const ok = (posts || []).filter((p) => p.fecha && p.likes != null && Date.now() - new Date(p.fecha) > 86400_000).map((p) => ({ ...p, v: (Number(p.likes) || 0) + 2 * (Number(p.comentarios) || 0) }));
    if (ok.length < 5) return false;
    const normal = mediana(ok.map((p) => p.v)) + 1;
    for (const p of ok) filas.push({ cuenta: nombre, peso, tipo: p.tipo, ...local(p.fecha, tz), r: Math.min(4, (p.v + 1) / normal) }); // tope: un viral no decide solo
    return true;
  };
  const n = cuentas.filter((c) => usar(c.cuenta, c.posts_recientes, 1)).length;
  const conMios = mios.length >= 8 && usar('propia', mios, 2);
  const grupo = (llave, min) => {
    const g = new Map();
    for (const f of filas) for (const [k, w] of llave(f)) { if (!g.has(k)) g.set(k, []); g.get(k).push({ f, w: w * f.peso }); }
    return [...g].map(([k, l]) => {
      const w = l.reduce((a, x) => a + x.w, 0), centro = l.filter((x) => x.w >= x.f.peso);
      // Con pocos posts el resultado se acerca a "normal" (1) para no recomendar por casualidad.
      return { k, veces: (l.reduce((a, x) => a + x.f.r * x.w, 0) + 3) / (w + 3), posts: centro.length, cuentas: new Set(l.map((x) => x.f.cuenta)).size };
    }).filter((x) => x.posts >= min && (x.cuentas >= 2 || n + conMios < 2)).sort((a, b) => b.veces - a.veces);
  };
  const horas = [];
  // La hora vecina también cuenta, a la mitad: publicar a las 18 o a las 19 es casi lo mismo.
  for (const h of grupo((f) => [[f.hora, 1], [(f.hora + 23) % 24, 0.5], [(f.hora + 1) % 24, 0.5]], 2)) if (horas.length < 3 && !horas.some((x) => Math.min(Math.abs(x.hora - h.k), 24 - Math.abs(x.hora - h.k)) < 2)) horas.push({ hora: h.k, veces: h.veces, posts: h.posts });
  const buenas = (l) => { const s = l.filter((x) => x.veces > 1.03); return s.length ? s : l.slice(0, 1); };
  return {
    horas: buenas(horas), dias: buenas(grupo((f) => [[f.dia, 1]], 3)).slice(0, 3).map((x) => ({ dia: DIAS[x.k], veces: x.veces, posts: x.posts })),
    formatos: grupo((f) => [[FORMATO[f.tipo] || f.tipo, 1]], 3).slice(0, 3).map((x) => ({ formato: x.k, veces: x.veces, posts: x.posts })),
    posts: filas.length, cuentas: n, propios: conMios ? mios.length : 0, mios_guardados: mios.length, promedio: filas.length ? media(filas.map((f) => f.r)) : null,
  };
}
