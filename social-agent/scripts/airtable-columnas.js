// Nombres de las columnas de las tablas del bot en el Airtable de una marca (para conectarlas). No imprime datos: solo el tipo de cada columna.
//   node --env-file=.env scripts/airtable-columnas.js inhouse-work tblXXXXXXXXXXXXXX tblYYYYYYYYYYYYYY
import * as db from '../src/db.js';
import { leerRegistros } from '../src/airtable.js';
import * as conoc from '../src/conocimiento.js';

db.openDb();
const [slug, ...tablas] = process.argv.slice(2), c = db.listClients().find((x) => x.slug === slug);
if (!c) { console.error(`No existe la marca ${slug}`); process.exit(1); }
const k = conoc.actual(c.id), a = db.clientCredentials(c)?.airtable;
console.log(`Texto del agente: ${k ? `${k.texto.length} letras, versión ${k.version}, guardado ${k.actualizado}, empieza "${k.texto.slice(0, 60).replace(/\s+/g, ' ')}"` : 'vacío'}`);
console.log(`¿Es la versión nueva de Inhouse (secciones 10 y 11)? ${/## 11\. Seguimiento/.test(k?.texto || '') && /## 10\. Aviso/.test(k?.texto || '') ? 'SÍ' : 'NO'}`);
console.log(`Horario: ${JSON.stringify({ modo: c.config.ia_modo, equipo: c.config.horario_equipo })}`);
if (!a?.token) { console.log('Airtable: no conectado'); process.exit(0); }
const tipo = (v) => (Array.isArray(v) ? (v.every((x) => /^rec\w{14}$/.test(x)) ? 'liga a otra tabla' : v[0]?.url ? 'adjunto' : 'lista') : typeof v === 'number' ? 'número' : typeof v === 'boolean' ? 'casilla'
  : /^\d{4}-\d\d-\d\dT/.test(v) ? 'fecha y hora' : /^\d{4}-\d\d-\d\d$/.test(v) ? 'fecha' : /^https?:/.test(v) ? 'link' : /^\d{1,2}:\d\d/.test(v) ? 'hora como texto' : 'texto');
for (const t of tablas) {
  try {
    const regs = await leerRegistros({ token: a.token, base: a.base, tabla: t }), cols = new Map();
    for (const r of regs) for (const [n, v] of Object.entries(r.fields || {})) { const x = cols.get(n) || { n: 0, t: new Set(), v: new Set() }; x.n++; x.t.add(tipo(v)); if (/estatus|estado|status|pagad|sede|sucursal|ubicaci/i.test(n) && typeof v === 'string' && v.length < 40) x.v.add(v); cols.set(n, x); }
    console.log(`\n✔ Tabla ${t}: ${regs.length} filas`);
    for (const [n, x] of cols) console.log(`  - ${n} · ${[...x.t].join('/')} · llena en ${x.n}${x.v.size && x.v.size <= 12 ? ` · opciones: ${[...x.v].join(' | ')}` : ''}`);
  } catch (e) { console.log(`\n✖ Tabla ${t}: ${e.message}`); }
}
process.exit(0);
