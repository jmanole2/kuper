// Marca de demostración para el revisor de Meta: comentarios, publicaciones y un chat DE EJEMPLO, sin datos de ningún cliente
// y sin conexión a Meta ni publicaciones automáticas. Se puede correr varias veces. El acceso se crea aparte en /admin/usuarios.
//   node scripts/demo-revisor.js            crea o repone la marca
//   node scripts/demo-revisor.js --borrar   la quita junto con sus accesos (cuando Meta ya contestó)
import fs from 'node:fs';
import path from 'node:path';
import * as db from '../src/db.js';
import { mediaDir } from '../src/config.js';
import { ensureTables } from '../src/engage/comentarios.js';

const SLUG = 'demo-meta', NOMBRE = 'Demo Café (sample data)';
ensureTables();
const D = db.getDb();
let c = db.listClients().find((x) => x.slug === SLUG);
if (process.argv.includes('--borrar')) {
  if (!c) { console.log('No hay marca de demostración.'); process.exit(0); }
  for (const u of db.listUsers().filter((x) => x.rol === 'cliente' && x.client_id === c.id)) db.deleteUser(u.id);
  D.prepare('DELETE FROM clients WHERE id = ? AND slug = ?').run(c.id, SLUG);
  console.log('✔ Se borró la marca de demostración y sus accesos.'); process.exit(0);
}
const config = { plan: { servicios: { redes: true, chat: true, agenda: false, comentarios: true, llamadas: false, blog: false, videollamadas: false }, cobro: 'cortesia' }, comentarios: { activo: false, revision: true } };
if (c) db.updateClient(c.id, { nombre: NOMBRE, config, credentials: {} });
else c = db.createClient({ slug: SLUG, nombre: NOMBRE, perfil: { cliente: NOMBRE, pilares_de_contenido: [{ nombre: 'Menú' }] }, config, credentials: {} });
for (const t of ['posts', 'leads', 'comentarios']) D.prepare(`DELETE FROM ${t} WHERE client_id = ?`).run(c.id);

const hace = (h) => new Date(Date.now() - h * 3600_000).toISOString();
fs.mkdirSync(mediaDir(), { recursive: true });
[['facebook', 'papel', 'Nuevo horario de fin de semana', 'Este fin de semana abrimos de 9:00 a 20:00. ¡Te esperamos!', 30], ['instagram', 'luz', 'Café de temporada', 'Ya llegó el café de temporada. ¿Ya lo probaste?', 54]].forEach(([red, muestra, tema, copy, h]) => {
  const img = path.join(mediaDir(), `${SLUG}-${red}.jpg`);
  fs.copyFileSync(path.join(import.meta.dirname, '../assets/lineas', `${muestra}.jpg`), img);
  const p = db.createPost({ client_id: c.id, plataforma: red, status: 'publicado', scheduled_at: hace(h) });
  db.updatePost(p.id, { status: 'publicado', tema, pilar: 'Menú', formato: 'imagen_estatica', copy_final: copy, hashtags: ['#Demo'], image_path: img, alt_text: tema, published_at: hace(h), salida: { tema, variantes_copy: [{ copy, hashtags: ['#Demo'] }] } });
});
const com = D.prepare(`INSERT INTO comentarios (comment_id, client_id, canal, post_texto, usuario, texto, comentado_at, intencion, publica, status, autor) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
[['facebook', 'Nuevo horario de fin de semana', 'Sample customer 1', '¿Qué horario tienen el domingo?', 5, 'pregunta', '¡Hola! El domingo abrimos de 9:00 a 20:00. Te esperamos.', 'enviado'],
  ['instagram', 'Café de temporada', 'sample_customer_2', '¿Dónde están ubicados?', 3, 'pregunta', '¡Hola! Estamos en el centro, a una cuadra de la plaza principal.', 'enviado'],
  ['instagram', 'Café de temporada', 'sample_customer_3', '¡Me encantó!', 2, 'elogio', '¡Qué gusto! Gracias por visitarnos.', 'enviado']]
  .forEach(([canal, post, u, texto, h, i, r, s], n) => com.run(`${SLUG}-${n}`, c.id, canal, post, u, texto, hace(h), i, r, s, 'Demo'));
for (const [rol, texto] of [['lead', 'Hola, ¿qué horario tienen hoy?'], ['agente', '¡Hola! Hoy abrimos de 9:00 a 20:00. ¿Te ayudo con algo más?'], ['lead', '¿Dónde están ubicados?'], ['agente', 'Estamos en el centro, a una cuadra de la plaza principal.']]) db.addLeadMessage(c.id, { usuario: 'sample_customer_1', nombre: 'Sample customer 1', origen: 'facebook' }, { rol, texto });
console.log(`✔ Lista la marca "${NOMBRE}". Ahora crea su acceso en el panel → Usuarios, con rol Cliente y esa marca.`);
