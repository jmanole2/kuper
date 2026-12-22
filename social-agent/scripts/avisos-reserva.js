// Aviso de las 8:00 del día de la reserva: conectar tablas, crear la plantilla, probar y encender. No imprime Wi-Fi ni teléfonos completos.
//   sudo -u agente /opt/agente-social/node/bin/node --env-file=.env scripts/avisos-reserva.js inhouse-work <paso>
// Pasos: conectar <tblDatosSede> <tblReservas> · plantilla (la manda a revisión de Meta) · estado · encender · apagar
import * as db from '../src/db.js';
import * as A from '../src/avisos-reserva.js';
import { crearPlantilla, todasPlantillas } from '../src/difusion.js';

db.openDb();
const [slug, paso = 'estado', ...x] = process.argv.slice(2);
const c = db.listClients().find((k) => k.slug === slug);
if (!c) { console.error(`No existe la marca "${slug}"`); process.exit(1); }
const poner = (activo) => db.updateClient(c.id, { config: { ...c.config, aviso_reserva: { ...(c.config.aviso_reserva || {}), activo } } });
const plantilla = async () => (await todasPlantillas(c, { fresca: true }))?.find((t) => t.nombre === A.ajustes(c).plantilla);
try {
  if (paso === 'conectar') {
    const creds = db.clientCredentials(c), [datos, reservas] = x;
    if (!creds.airtable?.token) throw new Error('Primero conecta Airtable en el panel.');
    if (![datos, reservas].every((t) => /^tbl\w{14}$/.test(t || ''))) throw new Error('Faltan los dos códigos tbl…');
    db.updateClient(c.id, { credentials: { ...creds, airtable: { ...creds.airtable, datos, reservas } } });
    console.log(`✔ Tablas conectadas. El agente ya tiene los datos de ${(await A.sincronizar(db.getClient(c.id))).split('\n- ').length - 1} sedes (sin Wi-Fi).`);
  } else if (paso === 'plantilla') {
    const ya = await plantilla();
    if (ya) console.log(`· La plantilla ya existe: ${ya.estado}`);
    else { const r = await crearPlantilla(c, A.PLANTILLA); console.log(`✔ Plantilla ${r.nombre} enviada a Meta: ${r.estado}`); }
  } else if (paso === 'encender') {
    const p = await plantilla();
    if (p?.estado !== 'APPROVED') throw new Error(`Todavía no se puede: la plantilla está ${p?.estado || 'sin crear'}.`);
    await A.deHoy(c); poner(true); console.log('✔ Encendido: sale desde las 8:00 del día de cada reserva.');
  } else if (paso === 'apagar') { poner(false); console.log('✔ Apagado.'); }
  if (['conectar', 'estado'].includes(paso)) {
    const k = db.getClient(c.id), hoy = await A.deHoy(k);
    console.log(`Aviso de reservas: ${A.ajustes(k).activo ? 'encendido' : 'apagado'} · Plantilla: ${await plantilla().then((p) => p?.estado || 'sin crear').catch((e) => e.message)}`);
    console.log(`Reservas pagadas de hoy: ${hoy.length}`);
    for (const r of hoy) console.log(`  - ${r.sede} ${r.vals[1]} a ${r.vals[2]} · …${r.telefono.slice(-4)} · ${r.faltan.length ? `FALTA ${r.faltan.join(', ')}` : 'completa'}`);
  }
} catch (e) { console.error(`✖ ${e.message}`); process.exit(1); }
process.exit(0);
