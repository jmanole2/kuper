// Cotización en PDF durante la demo ("cotizador" en demos/<demo>.json): la asistente usa cotizar_evento en el chat o en la llamada,
// el servidor hace las cuentas con la lista de precios y la página enseña la cotización lista para abrir o mandar por WhatsApp.
import { mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearPdf, ANCHO } from './pdf.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const DIA = 86400000, GUARDAR_DIAS = 30;
export const pesos = (n) => `$${Number(n).toLocaleString('en-US')}`;
const fechaLarga = (iso) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00Z`));
const sumar = (iso, d) => new Date(Date.parse(`${iso}T12:00:00Z`) + d * DIA).toISOString().slice(0, 10);
const hoyEn = (tz, t) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const fechaValida = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && new Date(`${s}T12:00:00Z`).toString() !== 'Invalid Date' && sumar(s, 0) === s ? s : '');

export const esquema = (c) => ({ type: 'object', required: ['adultos', 'nombre'], properties: {
  nombre: { type: 'string', description: 'Nombre de quien pide la cotización.' },
  adultos: { type: 'integer', description: `Invitados adultos (de ${c.ninos.a + 1} años en adelante).` },
  ninos: { type: 'integer', description: `Niños de ${c.ninos.de} a ${c.ninos.a} años. 0 si no van o no lo dijo.` },
  paquete: { type: 'string', enum: [...c.paquetes.map((p) => p.id), 'comparar'], description: 'Paquete elegido. "comparar" si todavía no decide: la cotización trae los tres.' },
  fecha: { type: 'string', description: 'Fecha del evento en formato AAAA-MM-DD, solo si dio día exacto.' },
  fecha_texto: { type: 'string', description: 'Fecha aproximada como la dijo, si no dio día exacto. Ej.: "mayo de 2027".' },
  festejada: { type: 'string', description: 'Nombre de la festejada, si lo dijo.' } } });
export const descripcion = (c) => `Hace la cotización formal de ${c.evento} en PDF y se la enseña a la persona en su pantalla. Úsala siempre que haya que dar un total, y otra vez si cambian los datos.`;

const precioDe = (p, n) => p.precios.find(([a, b]) => n >= a && n <= b)?.[2];
/** Mesas de 10; con 8 o más personas sobrantes se incluye otra. */
export const mesas = (n) => Math.floor(n / 10) + (n % 10 >= 8 ? 1 : 0);

/** Las cuentas. Devuelve { error } (texto para la asistente) o la cotización. */
export function calcular(demo, args = {}, ahora = Date.now()) {
  const c = demo.cotizador, adultos = Math.round(Number(args.adultos)), ninos = Math.max(0, Math.round(Number(args.ninos) || 0));
  const nombre = String(args.nombre || '').replace(/\s+/g, ' ').trim().slice(0, 60), hoy = hoyEn(demo.zona_horaria, ahora);
  if (!Number.isFinite(adultos) || adultos <= 0) return { error: 'Falta el número de adultos: pregúntalo.' };
  if (!nombre) return { error: 'Falta el nombre de quien pide la cotización: pregúntalo.' };
  if (adultos < c.minimo) return { error: `Los paquetes son desde ${c.minimo} adultos (los niños son aparte). No des precio: ofrece cotizar ${c.minimo} o que un ejecutivo le haga un presupuesto especial, y toma su WhatsApp.` };
  if (adultos + ninos > c.maximo) return { error: `Son ${adultos + ninos} personas y los paquetes llegan a ${c.maximo}. No des precio: toma sus datos para que un ejecutivo lo revise.` };
  const fecha = fechaValida(args.fecha);
  if (fecha && fecha <= hoy) return { error: `La fecha ${fecha} ya pasó: confirma el día y el año.` };
  const opciones = c.paquetes.map((p) => { const precio = precioDe(p, adultos); return { id: p.id, nombre: p.nombre, resumen: p.resumen, precio, total: precio * adultos + ninos * c.ninos.precio }; });
  const elegido = opciones.find((o) => o.id === args.paquete) || null;
  // Al subir de rango baja el precio por persona: a veces invitar a más gente cuesta menos.
  let ahorro = null;
  if (elegido) {
    const p = c.paquetes.find((x) => x.id === elegido.id), sig = p.precios.find(([a]) => a > adultos);
    if (sig && sig[0] + ninos <= c.maximo && sig[0] * sig[2] < adultos * elegido.precio) ahorro = { personas: sig[0], total: sig[0] * sig[2] + ninos * c.ninos.precio, menos: adultos * elegido.precio - sig[0] * sig[2] };
  }
  return { nombre, festejada: String(args.festejada || '').replace(/\s+/g, ' ').trim().slice(0, 40), adultos, ninos, fecha, fecha_texto: fecha ? fechaLarga(fecha) : String(args.fecha_texto || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Por definir',
    hoy, vigencia: sumar(hoy, c.vigencia_dias), liquidar: fecha ? sumar(fecha, -c.liquidar_dias) : '', mesas: mesas(adultos), opciones, elegido, ahorro };
}

/** Lo que lee la asistente después de cotizar. */
export function paraAsistente(q, c) {
  const l = q.elegido ? [`${q.elegido.nombre}: ${q.adultos} adultos a ${pesos(q.elegido.precio)}${q.ninos ? ` más ${q.ninos} niños a ${pesos(c.ninos.precio)}` : ''}. Total ${pesos(q.elegido.total)} más IVA.`]
    : q.opciones.map((o) => `${o.nombre}: total ${pesos(o.total)} más IVA (${pesos(o.precio)} por adulto).`);
  if (q.ahorro) l.push(`Consejo de ahorro: con ${q.ahorro.personas} adultos el total baja a ${pesos(q.ahorro.total)}, ${pesos(q.ahorro.menos)} menos, porque baja el precio por persona.`);
  return `Cotización ${q.folio} lista; el PDF ya apareció en su pantalla.\n${l.join('\n')}\nAparta la fecha con ${pesos(c.apartado)}. Vigencia: ${c.vigencia_dias} días. Dile el total en una frase, que ya tiene el PDF en pantalla, e invita a visitar el salón.`;
}
export const tarjeta = (q) => ({ id: q.id, folio: q.folio, url: `/cotizacion/${q.id}.pdf`, titulo: q.elegido ? q.elegido.nombre : 'Comparativo de paquetes', detalle: `${q.adultos} adultos${q.ninos ? ` + ${q.ninos} niños` : ''} · ${q.fecha_texto}`,
  total: q.elegido ? `${pesos(q.elegido.total)} + IVA` : `Desde ${pesos(Math.min(...q.opciones.map((o) => o.total)))} + IVA` });

export function almacen(dir) {
  const ruta = (id) => join(dir, `${id}.json`), porLlamada = new Map();
  return {
    crear(clave, demo, args, llamada = '') {
      const q = calcular(demo, args);
      if (q.error) return { texto: q.error };
      mkdirSync(dir, { recursive: true });
      for (const f of readdirSync(dir)) { try { if (statSync(join(dir, f)).mtimeMs < Date.now() - GUARDAR_DIAS * DIA) unlinkSync(join(dir, f)); } catch { /* ya no está */ } }
      const id = randomBytes(9).toString('base64url');
      Object.assign(q, { id, demo: clave, folio: `${clave.slice(0, 3).toUpperCase()}-${q.hoy.slice(2).replaceAll('-', '')}-${randomBytes(2).toString('hex').toUpperCase()}` });
      writeFileSync(ruta(id), JSON.stringify(q));
      if (llamada) { porLlamada.set(llamada, tarjeta(q)); if (porLlamada.size > 300) porLlamada.delete(porLlamada.keys().next().value); }
      return { texto: paraAsistente(q, demo.cotizador), tarjeta: tarjeta(q) };
    },
    leer: (id) => (/^[\w-]{12}$/.test(String(id || '')) && existsSync(ruta(id)) ? JSON.parse(readFileSync(ruta(id), 'utf8')) : null),
    deLlamada: (llamada) => porLlamada.get(String(llamada || '')) || null,
  };
}

// ------------------------------------------------------------ PDF
export function pdf(demo, q) {
  const c = demo.cotizador, ORO = c.color, TINTA = '#2b2620', GRIS = '#7a7166', CREMA = '#faf6ec', M = 54, D = ANCHO - M, A = D - M;
  const logo = readFileSync(resolve(aqui, c.logo)), p = crearPdf({ titulo: `Cotización ${q.folio} · ${demo.negocio}` });
  const pie = (n) => p.linea(M, 744, D, 744, { color: ORO }).texto(c.contacto[0], M, 756, { t: 7.5, color: GRIS }).texto(c.contacto[1], M, 766, { t: 7.5, color: GRIS }).texto(`${n} / 2`, D, 756, { t: 7.5, color: GRIS, al: 'der' })
    .texto('Demostración preparada por Kuper Media. No es una cotización oficial del salón.', M, 777, { f: 'b', t: 7.5, color: '#a33a2a' });
  const seccion = (s, y) => { p.texto(s, M, y, { f: 't', t: 14, color: TINTA }); p.linea(M, y + 7, D, y + 7, { color: ORO, g: 0.6 }); return y + 24; };

  p.pagina().caja(0, 0, ANCHO, 7, { relleno: ORO }).imagen(logo, M - 6, 24, 88, 88);
  p.texto(`Cotización de ${c.evento}`, D, 58, { f: 't', t: 25, color: TINTA, al: 'der' }).texto(q.festejada ? `Los ${c.evento} de ${q.festejada}` : demo.negocio, D, 78, { f: 'i', t: 14, color: ORO, al: 'der' })
    .texto(`Folio ${q.folio}`, D, 97, { t: 8.5, color: GRIS, al: 'der' });
  p.caja(M, 124, A, 74, { relleno: CREMA });
  const dato = (e, v, x, y) => p.texto(e.toUpperCase(), x, y, { f: 'b', t: 7, color: ORO }).texto(v, x, y + 14, { t: 11, color: TINTA });
  dato('Preparada para', q.nombre.slice(0, 32), M + 14, 142); dato('Fecha del evento', q.fecha_texto, M + 210, 142);
  dato('Invitados', `${q.adultos} adultos${q.ninos ? ` + ${q.ninos} niños` : ''}`, M + 14, 174); dato('Mesas incluidas', `${q.mesas} mesas`, M + 210, 174); dato('Vigente hasta', fechaLarga(q.vigencia).replace(/^[^ ]+ /, ''), M + 340, 174);

  let y = 228;
  if (q.elegido) {
    y = seccion(q.elegido.nombre, y);
    p.texto('CONCEPTO', M, y, { f: 'b', t: 7.5, color: GRIS }).texto('CANTIDAD', 340, y, { f: 'b', t: 7.5, color: GRIS, al: 'der' }).texto('PRECIO', 440, y, { f: 'b', t: 7.5, color: GRIS, al: 'der' }).texto('IMPORTE', D, y, { f: 'b', t: 7.5, color: GRIS, al: 'der' }); y += 18;
    const fila = (a, n, pr) => { p.texto(a, M, y, { t: 10.5 }).texto(String(n), 340, y, { t: 10.5, al: 'der' }).texto(pesos(pr), 440, y, { t: 10.5, al: 'der' }).texto(pesos(n * pr), D, y, { t: 10.5, al: 'der' }); p.linea(M, y + 7, D, y + 7, { color: '#e6dfd0', g: 0.5 }); y += 21; };
    fila('Adultos', q.adultos, q.elegido.precio);
    if (q.ninos) fila(`Niños de ${c.ninos.de} a ${c.ninos.a} años`, q.ninos, c.ninos.precio);
    p.caja(M, y - 4, A, 40, { relleno: TINTA }).texto('Total', M + 16, y + 21, { f: 't', t: 15, color: '#ffffff' }).texto('más IVA', D - 16, y + 27, { t: 8, color: '#e8d9b0', al: 'der' }).texto(pesos(q.elegido.total), D - 16, y + 15, { f: 'b', t: 17, color: '#ffffff', al: 'der' });
    y += 66;
  }
  y = seccion(q.elegido ? 'Compara con los otros paquetes' : 'Tus tres opciones', y);
  const w = (A - 20) / 3;
  q.opciones.forEach((o, i) => {
    const x = M + i * (w + 10), on = q.elegido?.id === o.id;
    p.caja(x, y - 8, w, 88, on ? { relleno: CREMA, borde: ORO, g: 1.6 } : { borde: '#ddd4c2' });
    p.texto(o.nombre, x + w / 2, y + 12, { f: 't', t: 12, color: TINTA, al: 'cen' }).texto(o.resumen, x + w / 2, y + 27, { t: 7.2, color: GRIS, al: 'cen' })
      .texto(pesos(o.total), x + w / 2, y + 49, { f: 'b', t: 15, color: on ? ORO : TINTA, al: 'cen' }).texto(`${pesos(o.precio)} por adulto, más IVA`, x + w / 2, y + 65, { t: 7.5, color: GRIS, al: 'cen' });
  });
  y += 110;
  y = seccion('Cómo apartar tu fecha', y);
  const pagos = [['1', `Aparta con ${pesos(c.apartado)}`, 'Reserva tu fecha y tu paquete.'], ['2', `${pesos(c.contrato)} y firma de contrato`, `Dentro de los ${c.contrato_dias} días naturales siguientes. Trae tu identificación oficial.`],
    ['3', 'Pagos mensuales', q.liquidar ? `El total queda liquidado a más tardar el ${fechaLarga(q.liquidar)}.` : `El total queda liquidado ${c.liquidar_dias} días antes del evento.`]];
  for (const [n, a, b] of pagos) { p.caja(M, y - 11, 17, 17, { relleno: ORO }).texto(n, M + 8.5, y + 1.5, { f: 'b', t: 9.5, color: '#ffffff', al: 'cen' }).texto(a, M + 27, y - 2, { f: 'b', t: 10.5, color: TINTA }).texto(b, M + 27, y + 10, { t: 9, color: GRIS }); y += 33; }
  pie(1);

  p.pagina().caja(0, 0, ANCHO, 7, { relleno: ORO });
  const paq = c.paquetes.find((x) => x.id === q.elegido?.id);
  y = 52;
  if (paq) { y = seccion(`Todo lo que incluye tu ${paq.nombre}`, y); for (const [t, s] of paq.incluye) { p.texto(t, M, y, { f: 'b', t: 9.5, color: ORO }); y = p.parrafo(s, M + 92, y, A - 92, { t: 9.5, color: TINTA }) + 8; } } else {
    for (const x of c.paquetes) { y = seccion(x.nombre, y); y = p.parrafo(x.incluye.slice(0, 7).filter(([t]) => t !== 'Personal').map(([, s]) => s).join('. ') + '.', M, y, A, { t: 9, color: TINTA }) + 14; }
    y = p.parrafo(`Los tres incluyen: ${c.paquetes[0].incluye.slice(-2).map(([, s]) => s).join('. ')}.`, M, y, A, { t: 9, color: GRIS }) + 6; }
  y = seccion('Condiciones', y + 14);
  for (const s of c.condiciones) { p.texto('•', M, y, { color: ORO }); y = p.parrafo(s, M + 12, y, A - 12, { t: 9, color: TINTA }) + 4; }
  p.caja(M, y + 12, A, 54, { relleno: CREMA }).texto('Ven a conocer el salón', M + 16, y + 35, { f: 't', t: 14, color: TINTA }).texto(`${demo.horario[0].toUpperCase()}${demo.horario.slice(1)}`, M + 16, y + 52, { t: 9.5, color: GRIS });
  pie(2);
  return p.fin();
}
