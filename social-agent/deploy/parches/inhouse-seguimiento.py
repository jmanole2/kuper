#!/usr/bin/env python3
# Agente de WhatsApp de Inhouse: seguimiento automático más prudente y aviso urgente de "cliente en la puerta".
#   sudo python3 inhouse-seguimiento.py /opt/inhouse-agent && sudo systemctl restart inhouse-agent
# Deja copia de cada archivo en *.antes-seguimiento. Si algo no coincide, no cambia nada. Se puede correr dos veces.
import os, sys, shutil, subprocess
raiz = sys.argv[1] if len(sys.argv) > 1 else '/opt/inhouse-agent'
src = os.path.join(raiz, 'src')

FRENO = r'''
// ---- Cuándo NO insistir -----------------------------------------------------------------
// Un solo recordatorio automático por semana; nunca en domingo, ni a quien ya reservó o pagó, ni a quien ya
// pasó con el equipo (la siguiente palabra le toca a una persona, no al agente).
const DIA = 24 * HOUR;
const YA_RESERVO = /\b(ya (reserv[eé]|reservamos|pagu[eé]|pagamos|apart[eé]|apartamos)|(mi|nuestra) reserva|(tengo|tenemos|hice|hicimos) (una |la )?reserva)(?![\p{L}])/iu;
export function noInsistir(phone) {
  if (new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(now()) === 'Sun') return 'domingo';
  const hubo = (tipos, dias) => db.prepare(`SELECT 1 FROM events WHERE phone=? AND type IN (${tipos.map(() => '?').join(',')}) AND ts >= ? LIMIT 1`).get(phone, ...tipos, now() - dias * DIA);
  if (hubo(['followup_1', 'followup_2', 'followup_3'], 7)) return 'ya se le insistió';
  if (hubo(['escalado', 'pide_persona', 'detenido'], 7)) return 'lo tiene el equipo';
  if (hubo(['sala_reservada', 'cita_registrada', 'agendado'], 30)) return 'ya reservó';
  if (db.prepare("SELECT 1 FROM messages WHERE phone=? AND role='assistant' AND humano IS NOT NULL AND ts >= ? LIMIT 1").get(phone, now() - 7 * DIA)) return 'lo tiene el equipo';
  if (db.prepare("SELECT content FROM messages WHERE phone=? AND role='user' AND ts >= ?").all(phone, now() - 30 * DIA).some((m) => YA_RESERVO.test(m.content))) return 'ya reservó';
  return '';
}

async function followups() {'''

PUERTA = r'''
// Cliente en la puerta ("ya llegamos", "estoy afuera", "nadie abre"): aviso urgente al equipo en ese momento, aunque
// sea fin de semana o la conversación la tenga una persona. Uno cada 30 min por cliente.
export const EN_LA_PUERTA = /(?<![\p{L}])(ya (llegu[eé]|llegamos|estoy aqu[ií]|estamos aqu[ií])(?! (en|a) (la|su|tu) (p[aá]gina|web|sitio))|(estoy|estamos|sigo|seguimos) (aqu[ií] )?(afuera(?! (de|del) (la ciudad|m[eé]xico|cdmx|pa[ií]s|mi|horario))|en la (puerta|entrada))|nadie (me |nos )?abre|no (me|nos) abren?|(toco|tocamos|tocando) (el )?timbre)(?![\p{L}])/iu;
const avisosPuerta = new Map();
function clienteEnLaPuerta(id, texto) {
  if (!EN_LA_PUERTA.test(texto) || Date.now() - (avisosPuerta.get(id) || 0) < 30 * 60000) return;
  avisosPuerta.set(id, Date.now());
  panelAviso(id, { titulo: 'Cliente en la puerta: atiéndelo ya', texto: `Escribió: "${String(texto).slice(0, 300)}"`, urgente: true, correo: true });
}

let cola = Promise.resolve();'''

REGLA = r'''  fijo.push('CLIENTE EN LA PUERTA: si la persona dice que ya llegó, que está afuera o que nadie le abre, NO le preguntes qué busca ni le ofrezcas oficinas o salas. El equipo ya recibió un aviso urgente en automático. Contesta en una línea que ya avisaste al equipo que está ahí y pregúntale solo en qué sede está y a nombre de quién es la reserva, si no lo dijo. Si te lo dice o sigue esperando, usa escalar_humano con el motivo "Cliente en la puerta" más la sede y el nombre. No prometas en cuánto tiempo le abren.');
  const recursos = recursosDisponibles();'''

CAMBIOS = {
  'scheduler.js': ('noInsistir', [
    ('\nasync function followups() {', FRENO),
    ('    // Si la conversación quedó cerrada (el último mensaje', '    if (noInsistir(c.phone)) continue;\n    // Si la conversación quedó cerrada (el último mensaje')]),
  'panel.js': ('EN_LA_PUERTA', [
    ('\nlet cola = Promise.resolve();', PUERTA),
    ("  if (!panelOn()) return;\n  const body = { ...leadIdentity(id), rol:", "  if (!panelOn()) return;\n  if (role === 'user') cola.then(() => clienteEnLaPuerta(id, String(content)));\n  const body = { ...leadIdentity(id), rol:")]),
  'prompt.js': ('CLIENTE EN LA PUERTA', [('  const recursos = recursosDisponibles();', REGLA)]),
}
nuevos = {}
for f, (marca, reps) in CAMBIOS.items():
    p = os.path.join(src, f); s = open(p, encoding='utf-8').read()
    if marca in s: print('· ' + f + ': ya estaba'); continue
    for a, b in reps:
        if s.count(a) != 1: sys.exit('No encontré en ' + f + ': ' + a.strip()[:80] + '  (no cambié nada)')
        s = s.replace(a, b, 1)
    nuevos[p] = s
for p, s in nuevos.items():
    shutil.copy2(p, p + '.antes-seguimiento')
    with open(p, 'w', encoding='utf-8') as h: h.write(s)
node = os.path.join(raiz, 'node', 'bin', 'node')
if not os.path.exists(node): node = shutil.which('node') or 'node'
for p in nuevos:
    r = subprocess.run([node, '--check', p], capture_output=True, text=True, cwd=raiz)
    if r.returncode:
        for q in nuevos: shutil.copy2(q + '.antes-seguimiento', q)
        sys.exit('✖ Error de sintaxis en ' + p + ', regresé todo como estaba:\n' + r.stderr[-800:])
    print('✔ ' + os.path.basename(p))
print('Listo. Reinicia el agente: sudo systemctl restart inhouse-agent')
