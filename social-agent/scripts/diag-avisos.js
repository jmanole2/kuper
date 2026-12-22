// Revisa por dónde le llegan a una marca los avisos de su agente ("pasa con un asesor", "pide hablar con alguien"):
// correo de avisos, correo del panel (SMTP), notificaciones al celular de cada usuario y avisos de los últimos días.
// No imprime contraseñas ni correos completos.
//
//   cd /opt/agente-social/social-agent && sudo -u agente /opt/agente-social/node/bin/node --env-file=.env scripts/diag-avisos.js --slug inhouse-work
import * as db from '../src/db.js';
import { smtpConfigured } from '../src/notify.js';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : ''; };
const tapa = (e) => String(e || '').replace(/^(.{2})[^@]*(@.*)$/, '$1…$2');
db.openDb();
const c = db.listClients().find((x) => x.slug === arg('slug') || String(x.id) === arg('slug'));
if (!c) { console.error(`No existe la marca "${arg('slug')}". Marcas: ${db.listClients().map((x) => x.slug).join(', ')}`); process.exit(1); }
const g = db.getDb();
const correo = String(c.config?.notificaciones?.email || '').trim();
console.log(`Marca: ${c.nombre}`);
console.log(`${correo ? '✔' : '✖'} Correo de avisos (Configuración → Notificaciones): ${correo ? correo.split(',').map(tapa).join(', ') : 'NO configurado'}`);
console.log(`${smtpConfigured() ? '✔' : '✖'} El panel puede mandar correos (SMTP): ${smtpConfigured() ? 'sí' : 'NO'}`);
let subs = new Map();
try { for (const r of g.prepare('SELECT user_id, COUNT(*) n FROM push_subs GROUP BY user_id').all()) subs.set(r.user_id, r.n); } catch { /* nadie ha activado */ }
const usuarios = g.prepare("SELECT id, nombre, email, activo, COALESCE(permiso, '') permiso FROM users WHERE client_id = ? AND rol = 'cliente'").all(c.id);
console.log(`\nUsuarios de la marca (${usuarios.length}):`);
for (const u of usuarios) console.log(`  ${subs.get(u.id) ? '✔' : '✖'} ${u.nombre} (${tapa(u.email)})${u.activo ? '' : ' [bloqueado]'}${u.permiso === 'caja' ? ' [solo caja: no recibe avisos]' : ''}: ${subs.get(u.id) ? `notificaciones activas en ${subs.get(u.id)} dispositivo(s)` : 'sin notificaciones activas'}`);
const asign = g.prepare('SELECT asignado_id, COUNT(*) n FROM leads WHERE client_id = ? AND asignado_id IS NOT NULL GROUP BY asignado_id').all(c.id);
if (asign.length) console.log(`\nLeads con asesor asignado (el aviso le llega solo a él): ${asign.map((a) => `${usuarios.find((u) => u.id === a.asignado_id)?.nombre || `usuario ${a.asignado_id}`}: ${a.n}`).join(' · ')}`);
const av = g.prepare("SELECT created_at, detalle FROM events WHERE client_id = ? AND tipo = 'aviso_agente' AND created_at >= datetime('now', '-3 days') ORDER BY id DESC").all(c.id);
console.log(`\nAvisos del agente en 3 días: ${av.length}${av.length ? `. Últimos:\n${av.slice(0, 5).map((x) => `  ${x.created_at} · ${x.detalle.slice(0, 90)}`).join('\n')}` : ''}`);

// --tel 5512345678: qué pasó hoy con la conversación de ese número (para comprobar una prueba). Solo lee.
const tel = arg('tel').replace(/\D/g, '').slice(-10);
if (tel.length === 10) {
  const { ajustes } = await import('../src/traspasos.js');
  const todo = (sql, ...p) => { try { return g.prepare(sql).all(...p); } catch { return []; } }; // tabla que aún no existe
  const hora = (s) => new Date(`${String(s).replace(' ', 'T')}Z`).toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit' });
  const nombre = (id) => usuarios.find((u) => u.id === id)?.nombre || 'todo el equipo';
  const act = ajustes(c).activo;
  console.log(`\n=== Prueba del número terminado en ${tel.slice(-4)} (últimas 12 horas) ===\n${act ? '✔' : '✖'} Recordatorios de Equipo: ${act ? 'activados' : 'APAGADOS (panel → Equipo → activar y guardar)'}`);
  const leads = todo('SELECT * FROM leads WHERE client_id = ? AND telefono LIKE ? ORDER BY updated_at DESC', c.id, `%${tel}`);
  if (!leads.length) console.log('✖ Ese número no tiene conversación en el panel.');
  for (const l of leads) {
    console.log(`\nConversación de ${l.nombre || 'sin nombre'} · le avisa a: ${nombre(l.asignado_id)}`);
    for (const m of todo("SELECT * FROM lead_mensajes WHERE lead_id = ? AND created_at >= datetime('now', '-12 hours') ORDER BY id", l.id).slice(-14))
      console.log(`  ${hora(m.created_at)} ${{ lead: 'CLIENTE', agente: 'AGENTE ', humano: 'EQUIPO ' }[m.rol] || m.rol}${m.autor ? ` (${m.autor})` : ''}: ${m.texto.replace(/\s+/g, ' ').slice(0, 80)}`);
    const tr = todo("SELECT * FROM traspasos WHERE lead_id = ? AND creado_at >= datetime('now', '-12 hours') ORDER BY id", l.id);
    console.log(tr.length ? '1 y 2) Pases al equipo:' : `1 y 2) ✖ No se abrió ningún pase al equipo${act ? '' : ' (los recordatorios están apagados)'}.`);
    for (const t of tr) console.log(`  ${hora(t.creado_at)} "${String(t.titulo).slice(0, 60)}" → ${t.cerrado_at ? `${t.cierre === 'contestado' ? '✔' : '·'} cerrado ${hora(t.cerrado_at)} (${t.cierre})` : 'sigue ABIERTO: nadie del equipo ha contestado'}`);
    const av2 = todo("SELECT * FROM avisos_panel WHERE client_id = ? AND url LIKE ? AND created_at >= datetime('now', '-12 hours') ORDER BY id", c.id, `/app/leads/${l.id}/chat%`);
    console.log(av2.length ? 'Avisos que salieron en la campana del panel:' : 'Campana del panel: ningún aviso de este chat (solo cuenta desde la última actualización).');
    for (const a of av2) console.log(`  ${hora(a.created_at)} ${a.urgente ? '🔴 URGENTE ' : ''}${a.titulo.slice(0, 80)} → ${nombre(a.user_id)}`);
  }
  const puerta = todo("SELECT * FROM events WHERE client_id = ? AND tipo = 'aviso_agente' AND detalle LIKE '%en la puerta%' AND created_at >= datetime('now', '-12 hours') ORDER BY id", c.id);
  console.log(`\n3) Cliente en la puerta: ${puerta.length ? `✔ aviso recibido a las ${puerta.map((x) => hora(x.created_at)).join(', ')}` : '✖ no llegó ningún aviso al panel'}`);
}
