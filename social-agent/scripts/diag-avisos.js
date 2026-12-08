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
