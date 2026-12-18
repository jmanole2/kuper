// Carga la configuración de salas de juntas de un cliente y la prueba contra Google Calendar (solo lee, no crea eventos).
//   npm run configurar-salas -- <slug> <archivo.json>     (el JSON es el bloque "salas"; los IDs de calendario van aquí, no en el repo)
//   npm run configurar-salas -- <slug>                    (solo prueba lo que ya está guardado)
import fs from 'node:fs';
import * as db from '../src/db.js';
import * as salas from '../src/salas.js';
import { cleanCalendarId } from '../src/agenda/index.js';

const [slug, archivo] = process.argv.slice(2);
const c0 = db.listClients().find((x) => x.slug === slug);
if (!c0) { console.log(`No existe el cliente "${slug}". Slugs: ${db.listClients().map((x) => x.slug).join(', ')}`); process.exit(1); }
let c = c0;
if (archivo) {
  const nuevo = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  nuevo.espacios = (nuevo.espacios || []).map((e) => ({ ...e, calendar_id: cleanCalendarId(e.calendar_id) }));
  c = db.updateClient(c0.id, { config: { ...c0.config, salas: { ...(c0.config.salas || {}), ...nuevo } } });
  console.log('✔ Configuración de salas guardada.');
}
const cfg = salas.cfgSalas(c);
console.log(`Salas ${cfg.activo ? 'ACTIVAS' : 'APAGADAS (activo: false)'} · ${cfg.espacios.length} salas · popup permitido en: ${cfg.dominios.join(', ') || '(ninguno)'}`);
for (const e of cfg.espacios) {
  try {
    const d = await salas.disponibilidad(c, { espacio: e.id, horas: 1, dias: 7 });
    const p = d.dias[0];
    console.log(`✔ ${e.sede} (${e.capacidad} pax, $${e.precio_hora}/h): ${d.dias.reduce((n, x) => n + x.horarios.length, 0)} horarios libres de 1 h en 7 días; el primero ${p ? salas.fmtCuando(p.horarios[0]) : '—'}`);
  } catch (err) { console.log(`✖ ${e.sede}: ${err.message}`); }
}
