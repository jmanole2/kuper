// Aviso del día de la reserva (lo pidió Inhouse): a las 8:00 (o 30 min antes si empieza más temprano), un solo WhatsApp por reserva pagada con Wi-Fi, manager,
// impresiones y cómo llegar. Sale de dos tablas del Airtable del cliente: "Datos sede" y "Reservas pagadas".
// También arma los datos generales de cada sede para el agente (SIN Wi-Fi: eso solo va en este aviso).
//
// credentials.airtable.datos / .reservas = id de cada tabla (misma base y token que las oficinas)
// client.config.aviso_reserva = { activo, plantilla, idioma }
import { config } from './config.js';
import * as db from './db.js';
import { leerRegistros } from './airtable.js';
import { limpiarCel } from './traspasos.js';
import { directo, enviarPlantilla, render } from './difusion.js';

export const hooks = { leer: (...a) => leerRegistros(...a), enviar: (...a) => enviarPlantilla(...a) }; // pruebas
const HORA = 8, DESDE = 5, INTENTOS = 3;
/** ¿Ya toca? Desde las 8:00 o, si la reserva empieza temprano, 30 minutos antes. */
const toca = (ini, ahora) => Number(partes(ahora).hour) >= HORA || ini - ahora <= 30 * 60000;
export const PLANTILLA = { nombre: 'reserva_hoy', categoria: 'UTILITY', idioma: 'es_MX',
  cuerpo: `Hola 😊 Datos para tu reserva de hoy en INHOUSE {{1}}, de {{2}} a {{3}}:
📶 Wi-Fi: {{4}} · Contraseña: {{5}}
☕ Café, té, agua o galletas: pídeselos a {{6}} al llegar.
🖨️ Impresiones: manda tu archivo por WhatsApp a tu manager: {{7}}
📍 Cómo llegar: {{8}}
Puedes llegar hasta 10 min antes; si la sala sigue ocupada, te pasamos a la sala de espera.
Recuerda: al terminar tienen 10 minutos para desocupar; después se cobra la hora siguiente.`,
  ejemplos: ['Del Valle', '10:00', '12:00', 'Red-Invitados', 'ejemplo123', 'Ana', 'https://wa.me/525500000000', 'https://maps.app.goo.gl/ejemplo'] };
const NOMBRES = ['sede', 'inicio', 'fin', 'red de Wi-Fi', 'contraseña de Wi-Fi', 'nombre del manager', 'WhatsApp del manager', 'link de Google Maps'];

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').toLowerCase().trim();
/** El valor de la columna con ese nombre exacto (sin importar acentos ni símbolos), en una sola línea. */
const col = (f, nombre) => { const k = Object.keys(f || {}).find((x) => norm(x) === norm(nombre)), v = k ? f[k] : ''; return (Array.isArray(v) ? v.join(', ') : String(v ?? '')).replace(/\s+/g, ' ').trim(); };
const liga = (s) => (/^https?:\/\/\S+$/.test(s) ? s : '');
const partes = (t) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t).map((p) => [p.type, p.value]));
const dia = (t) => { const p = partes(t); return `${p.year}-${p.month}-${p.day}`; };
const hhmm = (t) => { const p = partes(t); return `${Number(p.hour)}:${p.minute}`; };

const cred = (client) => { try { return db.clientCredentials(client)?.airtable || {}; } catch { return {}; } };
export const ajustes = (client) => ({ activo: client?.config?.aviso_reserva?.activo === true, plantilla: client?.config?.aviso_reserva?.plantilla || PLANTILLA.nombre, idioma: client?.config?.aviso_reserva?.idioma || 'es_MX' });

/** Datos generales de las sedes para "lo que sabe el agente". Solo las columnas que autorizó el cliente; nunca el Wi-Fi. */
export function textoSedes(registros) {
  const filas = registros.map((r) => r.fields || {}).filter((f) => col(f, 'Sede')).map((f) => {
    const pago = col(f, 'Formas de pago'), est = col(f, 'Estacionamiento cercano');
    return `- ${col(f, 'Sede')}: ${[col(f, 'Dirección'), liga(col(f, 'Link Google Maps')) && `Maps ${col(f, 'Link Google Maps')}`, est && `estacionamiento: ${est}`,
      liga(col(f, 'Link estacionamiento')) && !est.includes(col(f, 'Link estacionamiento')) && col(f, 'Link estacionamiento'), liga(col(f, 'Link valet parking')) && `valet ${col(f, 'Link valet parking')}`,
      pago && !/\d{8}/.test(pago.replace(/[ -]/g, '')) && `formas de pago: ${pago}`].filter(Boolean).join(' · ')}`; // las cuentas bancarias solo salen del texto del equipo
  });
  return filas.length ? `## Datos al día de cada sede\n${filas.join('\n')}` : '';
}
const CADA_MS = 15 * 60000, clave = (c) => `airtable_sedes:${c.id}`, leyendo = new Set();
/** Texto guardado de las sedes; cada 15 min se vuelve a leer en segundo plano. */
export function bloque(client) {
  const a = cred(client);
  if (!a.token || !a.datos) return '';
  let st = null; try { st = JSON.parse(db.kvGet(clave(client)) || 'null'); } catch { /* se vuelve a leer */ }
  if ((!st || Date.now() - st.at > CADA_MS) && !leyendo.has(client.id)) sincronizar(client).catch(() => {});
  return st?.texto || '';
}
export async function sincronizar(client) {
  const a = cred(client), prev = (() => { try { return JSON.parse(db.kvGet(clave(client)) || 'null'); } catch { return null; } })();
  leyendo.add(client.id);
  try {
    const texto = textoSedes(await hooks.leer({ token: a.token, base: a.base, tabla: a.datos }));
    db.kvSet(clave(client), JSON.stringify({ at: Date.now(), texto })); return texto;
  } catch (e) { db.kvSet(clave(client), JSON.stringify({ at: Date.now(), texto: prev?.texto || '', error: e.message })); throw e; } finally { leyendo.delete(client.id); }
}

/** Reservas pagadas de hoy, con lo que va en el mensaje y lo que falta. No manda nada. */
export async function deHoy(client, ahora = new Date()) {
  const a = cred(client);
  if (!a.token || !a.datos || !a.reservas) throw new Error('Faltan las tablas de sedes y reservas.');
  const [reservas, sedes] = await Promise.all([hooks.leer({ token: a.token, base: a.base, tabla: a.reservas }), hooks.leer({ token: a.token, base: a.base, tabla: a.datos })]);
  return reservas.map((r) => {
    const f = r.fields || {}, ini = new Date(col(f, 'Inicio')), fin = new Date(col(f, 'Fin')), sede = col(f, 'Sede');
    if (norm(col(f, 'Estatus')) !== 'pagada' || Number.isNaN(ini.getTime()) || dia(ini) !== dia(ahora)) return null;
    const s = sedes.find((x) => sede && norm(col(x.fields, 'Sede')) === norm(sede))?.fields || {};
    const vals = [sede, hhmm(ini), Number.isNaN(fin.getTime()) ? '' : hhmm(fin), col(s, 'Wi-Fi red'), col(s, 'Wi-Fi contraseña'), col(s, 'Manager (nombre corto)'), liga(col(s, 'Link WhatsApp manager')), liga(col(s, 'Link Google Maps'))];
    const telefono = limpiarCel(col(f, 'Teléfono')), faltan = [!telefono && 'teléfono', ...NOMBRES.map((n, i) => !vals[i] && n)].filter(Boolean);
    return { clave: `${r.id}:${ini.toISOString()}`, inicio: ini, telefono, vals, faltan, sede };
  }).filter(Boolean);
}

/** Cada 5 minutos: manda lo que falte de hoy, una sola vez por reserva y nunca después de la hora de inicio. */
export async function revisar(client, { ahora = new Date() } = {}) {
  const aj = ajustes(client), hoy = dia(ahora);
  if (!aj.activo || Number(partes(ahora).hour) < DESDE) return null;
  const res = { enviados: 0, omitidos: 0, errores: [] };
  for (const r of await deHoy(client, ahora)) {
    if (r.inicio <= ahora || !toca(r.inicio, ahora)) continue;
    const k = `aviso_reserva:${client.id}:${r.clave}`, st = String(db.kvGet(k) || ''), van = st.startsWith('error') ? Number(st.slice(5)) : 0;
    const quien = `${r.sede || 'sin sede'} ${hhmm(r.inicio)} · …${r.telefono.slice(-4)}`;
    if (st === 'enviado' || van >= INTENTOS) continue;
    if (r.faltan.length) { // se vuelve a revisar: si completan el dato antes de la hora, sí sale
      res.omitidos++;
      if (st !== `falta:${r.faltan}`) { db.kvSet(k, `falta:${r.faltan}`); db.logEvent({ clientId: client.id, tipo: 'aviso_reserva_falta', detalle: `${quien}: falta ${r.faltan.join(', ')}` }); }
      continue;
    }
    db.kvSet(k, 'enviado'); // antes de mandar: es preferible que falte uno a que llegue doble
    try {
      const lead = directo(client) ? db.getDb().prepare("SELECT id FROM leads WHERE client_id = ? AND substr(replace(replace(telefono, ' ', ''), '-', ''), -10) = ? LIMIT 1").get(client.id, r.telefono.slice(-10)) : null;
      await hooks.enviar(client, { telefono: r.telefono, plantilla: aj.plantilla, idioma: aj.idioma, vals: r.vals, largo: 300, leadId: lead?.id || null, autor: 'Aviso de reserva',
        texto: render(PLANTILLA.cuerpo, r.vals.map((v, i) => (i === 4 ? '(enviada al cliente)' : v))) }); // la contraseña no se guarda en el historial
      res.enviados++;
      db.logEvent({ clientId: client.id, tipo: 'aviso_reserva', detalle: quien });
    } catch (e) {
      if (!/timeout|aborted/i.test(`${e.name} ${e.message}`)) db.kvSet(k, `error${van + 1}`); // si se cortó la conexión pudo haber salido: no se repite
      res.errores.push(e.message);
      db.logEvent({ clientId: client.id, tipo: 'aviso_reserva_error', detalle: `${quien}: ${e.message}`.slice(0, 300) });
    }
  }
  return { hoy, ...res };
}
