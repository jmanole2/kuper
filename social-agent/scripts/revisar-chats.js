// Saca las conversaciones recientes de una o varias marcas para revisar qué contesta el agente. Solo lee: no cambia
// ni manda nada. Tapa nombres, teléfonos, correos, enlaces personales y números largos antes de escribir.
//   sudo -u agente /opt/agente-social/node/bin/node --env-file=.env scripts/revisar-chats.js amg- 14 > /root/chats-amg.txt
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../src/config.js';

const [prefijo = '', dias = '14', tope = '150'] = process.argv.slice(2);
if (!prefijo) { console.error('Falta la marca, por ejemplo: amg-'); process.exit(1); }
const d = new DatabaseSync(path.join(config.dataDir, 'agente.db'), { readOnly: true });
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMUNES = new Set(['hola', 'para', 'casa', 'mesa', 'bar', 'the', 'del', 'los', 'las']);
function tapar(texto, lead = {}) {
  let t = String(texto ?? '');
  t = t.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[correo]').replace(/https?:\/\/([^\s/?#]+)[^\s]*/gi, 'https://$1/…');
  for (const n of [lead.nombre, lead.usuario, lead.empresa].filter(Boolean).flatMap((x) => [x, ...String(x).split(/[\s@._-]+/)]).filter((x) => x.length >= 3 && !COMUNES.has(x.toLowerCase())).sort((a, b) => b.length - a.length))
    t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escRe(n)}(?![\\p{L}\\p{N}])`, 'giu'), '[nombre]');
  t = t.replace(/((?:a nombre de|me llamo|mi nombre es|soy)\s+)\p{Lu}[\p{L}]+(?:\s+\p{Lu}[\p{L}]+)*/gu, '$1[nombre]');
  return t.replace(/\+?\(?\d(?:[\s().-]*\d){7,}/g, (x) => (/^(\d{4}-\d\d-\d\d|\d{1,2}-\d{1,2}-\d{4})/.test(x) ? x : '[número]')).replace(/\s*\n\s*/g, ' / ').slice(0, 1500);
}
const fecha = (s) => new Intl.DateTimeFormat('es-MX', { timeZone: config.timezone, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(`${s.replace(' ', 'T')}Z`));
const marcas = d.prepare('SELECT id, slug, nombre, config_json FROM clients ORDER BY slug').all().filter((c) => (prefijo.endsWith('-') ? c.slug.startsWith(prefijo) : prefijo.split(',').includes(c.slug)));
if (!marcas.length) { console.error(`No hay marcas con "${prefijo}"`); process.exit(1); }
const desde = `-${Math.max(1, Number(dias) || 14)} days`;
let total = 0;
for (const c of marcas) {
  const leads = d.prepare(`SELECT l.id, l.nombre, l.usuario, l.empresa, l.origen, l.estado, l.control, COUNT(*) n FROM leads l JOIN lead_mensajes m ON m.lead_id = l.id
    WHERE l.client_id = ? AND m.created_at >= datetime('now', ?) GROUP BY l.id ORDER BY MAX(m.id) DESC`).all(c.id, desde);
  console.log(`\n######## ${c.nombre} (${c.slug}) · ${leads.length} conversaciones en ${dias} días${leads.length > tope ? ` · van las ${tope} más recientes` : ''}`);
  // Lo que el agente sabe hoy, para comparar sus respuestas con eso.
  let k = null; try { k = d.prepare('SELECT texto, created_at FROM conocimiento WHERE client_id = ? ORDER BY id DESC LIMIT 1').get(c.id); } catch { /* sin tabla */ }
  console.log(k ? `--- LO QUE SABE (${k.created_at.slice(0, 10)})\n${k.texto.split('\n').map((x) => tapar(x)).join('\n')}\n--- FIN` : '--- Sin conocimiento guardado en el panel');
  for (const a of JSON.parse(c.config_json || '{}').avisos_temporales || []) console.log(`AVISO TEMPORAL hasta ${a.hasta}: ${tapar(a.texto)}`);
  for (const l of leads.slice(0, Number(tope))) {
    total++;
    console.log(`\n=== ${c.slug} #${l.id} · ${l.origen} · ${l.estado}${l.control === 'humano' ? ' · atiende una persona' : ''}`);
    const ms = d.prepare("SELECT rol, texto, created_at FROM lead_mensajes WHERE lead_id = ? AND created_at >= datetime('now', ?) ORDER BY id DESC LIMIT 40").all(l.id, desde).reverse();
    for (const m of ms) console.log(`${fecha(m.created_at)} ${{ lead: 'CLIENTE', agente: 'IA', humano: 'EQUIPO' }[m.rol] || m.rol}: ${tapar(m.texto, l)}`);
  }
}
console.error(`✔ ${total} conversaciones de ${marcas.length} marcas: ${marcas.map((m) => m.slug).join(', ')}`);
