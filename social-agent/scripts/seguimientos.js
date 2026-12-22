// Plantillas de los seguimientos de 3, 7 y 14 días de Inhouse (Marketing).  Pasos: crear · estado
// "estado" termina bien solo si Meta ya aprobó las tres (sirve para encenderlas con && en el servidor).
//   sudo -u agente /opt/agente-social/node/bin/node --env-file=.env scripts/seguimientos.js inhouse-work crear
import * as db from '../src/db.js';
import { crearPlantilla, todasPlantillas } from '../src/difusion.js';

const TEXTOS = { seguimiento_3_dias: '¿Te gustaría venir a trabajar un día con tu equipo para conocer la casa?', seguimiento_7_dias: '¿Prefieres que ya no te dé seguimiento sobre la oficina disponible?', seguimiento_14_dias: 'Cualquier duda que tengas, aquí seguimos pendientes.' };
db.openDb();
const [slug, paso = 'estado'] = process.argv.slice(2), c = db.listClients().find((x) => x.slug === slug);
if (!c) { console.error(`No existe la marca "${slug}"`); process.exit(1); }
let faltan = 0;
try {
  const hay = await todasPlantillas(c, { fresca: true });
  if (!hay) throw new Error('Esta marca no tiene conectado en el panel el acceso a sus plantillas de WhatsApp.');
  for (const [nombre, cuerpo] of Object.entries(TEXTOS)) {
    let t = hay.find((x) => x.nombre === nombre && x.idioma === 'es_MX');
    if (!t && paso === 'crear') t = await crearPlantilla(c, { nombre, categoria: 'MARKETING', cuerpo }).catch((e) => ({ estado: `no se pudo crear: ${e.message}` }));
    if (t?.estado !== 'APPROVED') faltan++;
    console.log(`${t?.estado === 'APPROVED' ? '✔' : '·'} ${nombre}: ${{ APPROVED: 'aprobada', PENDING: 'en revisión de Meta', REJECTED: `rechazada ${t?.motivo || ''}` }[t?.estado] || t?.estado || 'sin crear'}`);
  }
} catch (e) { console.error(`✖ ${e.message}`); process.exit(1); }
process.exit(paso === 'estado' && faltan ? 1 : 0);
