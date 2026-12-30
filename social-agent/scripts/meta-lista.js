// Lista completa de permisos de Meta que usa el sistema y si la app de Kuper ya los tiene aprobados. Solo consulta; no imprime claves.
//   node --env-file=.env scripts/meta-lista.js
import { config } from '../src/config.js';
import { app } from './meta-permisos.js';

export const LISTA = [
  ['WhatsApp', { whatsapp_business_messaging: 'contestar y mandar mensajes, imágenes, videos, audios y documentos', whatsapp_business_management: 'conectar números y plantillas' }],
  ['Instagram: mensajes directos', { instagram_basic: 'ver la cuenta', instagram_manage_messages: 'contestar DM y mandar links' }],
  ['Messenger', { pages_messaging: 'contestar y mandar links, y escribirle a quien comenta', pages_manage_metadata: 'recibir los mensajes', pages_show_list: 'ver las páginas del cliente', business_management: 'entrar a las cuentas que comparten los clientes' }],
  ['Comentarios y palabra clave', { instagram_manage_comments: 'leer, contestar y ocultar en Instagram', pages_read_engagement: 'leer las publicaciones de Facebook', pages_read_user_content: 'leer los comentarios de Facebook', pages_manage_engagement: 'contestar y ocultar en Facebook' }],
  ['Publicar', { instagram_content_publish: 'posts, reels e historias en Instagram', pages_manage_posts: 'publicar en Facebook' }],
  ['Competencia y anuncios', { instagram_manage_insights: 'ver cuentas de la competencia', ads_read: 'gasto de anuncios; Meta lo pide también en Instagram para cuentas compartidas por un cliente', ads_management: 'públicos de anuncios; igual, para publicar en cuentas compartidas' }],
];
const id = process.argv[2] || config.whatsappApp.id;
if (!id) { console.log('✖ Falta META_APP_ID en el panel.'); process.exit(1); }
const a = await app(id);
if (!a.aprobados) { console.log('✖ Meta no me dejó ver los permisos de esa app.'); process.exit(1); }
const faltan = [];
for (const [grupo, permisos] of LISTA) {
  console.log(grupo);
  for (const [p, para] of Object.entries(permisos)) { const ok = a.aprobados.has(p); if (!ok) faltan.push(p); console.log(`   ${ok ? '✔ aprobado ' : '✖ FALTA    '} ${p} · ${para}`); }
}
console.log(faltan.length ? `\nFaltan ${faltan.length}: ${faltan.join(', ')}` : '\n✔ Están todos aprobados.');
process.exit(0);
