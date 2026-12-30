// Fechas del año en México para hacer publicaciones: el panel las sugiere y el post queda programado para ese día.
import { config } from './config.js';
import { addDays, localDate } from './schedule.js';

const FIJAS = [
  ['01-01', 'Año nuevo', 'saludo de año nuevo: feliz año a nuestros clientes y buenos deseos para el año que empieza'],
  ['01-04', 'Inicio de año', 'inicio de año: tres ideas sencillas y útiles para que nuestros clientes empiecen el año con el pie derecho'],
  ['01-06', 'Día de Reyes', 'saludo de Día de Reyes con la rosca y los regalos'],
  ['02-02', 'Día de la Candelaria', 'saludo del Día de la Candelaria: a quién le tocó el muñeco y pone los tamales'],
  ['02-14', 'Día del Amor y la Amistad', 'saludo del 14 de febrero, Día del Amor y la Amistad'],
  ['03-08', 'Día de la Mujer', 'mensaje respetuoso del Día Internacional de la Mujer, sin vender nada ni usar la palabra felicidades'],
  ['04-30', 'Día del Niño', 'saludo del Día del Niño y la Niña'],
  ['05-10', 'Día de las Madres', 'saludo del 10 de mayo, Día de las Madres'],
  ['05-15', 'Día del Maestro', 'saludo del Día del Maestro'],
  ['06-27', 'Día de las Pymes', 'mensaje del Día de las micro, pequeñas y medianas empresas: reconocer a quienes tienen un negocio'],
  ['07-30', 'Día de la Amistad', 'saludo del Día Internacional de la Amistad'],
  ['09-15', 'Fiestas patrias', 'saludo de fiestas patrias, el Día de la Independencia de México'],
  ['11-02', 'Día de Muertos', 'mensaje cálido del Día de Muertos, la ofrenda y a quienes recordamos'],
  ['12-24', 'Navidad', 'saludo de Navidad y Nochebuena para nuestros clientes'],
  ['12-31', 'Fin de año', 'mensaje de fin de año: gracias a nuestros clientes por este año'],
];
/** El n-ésimo día de la semana (0 = domingo) de un mes. */
const enesimo = (anio, mes, dia, n) => `${anio}-${String(mes).padStart(2, '0')}-${String(1 + ((dia - new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay() + 7) % 7) + (n - 1) * 7).padStart(2, '0')}`;
function delAnio(a) {
  return [...FIJAS.map(([d, nombre, tema]) => ({ fecha: `${a}-${d}`, nombre, tema })),
    { fecha: enesimo(a, 6, 0, 3), nombre: 'Día del Padre', tema: 'saludo del Día del Padre' },
    // Una semana antes: el Buen Fin es el fin de semana del tercer lunes de noviembre.
    { fecha: addDays(enesimo(a, 11, 1, 3), -10), nombre: 'Antes del Buen Fin', tema: 'ideas para prepararse con tiempo para el Buen Fin, sin inventar promociones ni descuentos nuestros' }];
}

/** Las siguientes fechas (hoy incluido). Si faltan muchos días para la próxima, al menos trae `min`. */
export function proximas(now = new Date(), { dias = 45, min = 3, max = 5 } = {}) {
  const hoy = localDate(now, config.timezone), anio = Number(hoy.slice(0, 4)), tope = addDays(hoy, dias);
  const l = [...delAnio(anio), ...delAnio(anio + 1)].filter((f) => f.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
  return l.filter((f, i) => i < min || f.fecha <= tope).slice(0, max);
}
