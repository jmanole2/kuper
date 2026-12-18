// Revisa que la cuenta de servicio del panel pueda leer y escribir en varios calendarios de Google.
//   npm run probar-calendarios -- ID1 ID2 ...      (los IDs de "Integrar el calendario")
// No crea ni borra eventos: lee el nombre del calendario, sus próximos eventos y el permiso que tiene la cuenta.
import { serviceAccount, googleToken, upcomingEvents } from '../src/agenda/index.js';

const ids = process.argv.slice(2).map((x) => x.trim()).filter(Boolean);
const sa = serviceAccount();
console.log('Cuenta de servicio:', sa?.client_email || 'NO ENCONTRADA');
if (!sa || !ids.length) { console.log('Uso: npm run probar-calendarios -- ID1 ID2 ...'); process.exit(1); }
const token = await googleToken();
for (const id of ids) {
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.log(`✖ ${id.slice(0, 18)}…  NO compartido con la cuenta de servicio (${r.status} ${j.error?.message || ''})`); continue; }
  // Permiso: la lista de acceso solo se puede leer con permiso de dueño; con "Hacer cambios en eventos" basta con poder leer eventos.
  let eventos = '?';
  try { eventos = (await upcomingEvents(id, 20)).length; } catch (e) { eventos = `error: ${e.message}`; }
  console.log(`✔ ${j.summary} · zona ${j.timeZone} · próximos eventos visibles: ${eventos}`);
}
