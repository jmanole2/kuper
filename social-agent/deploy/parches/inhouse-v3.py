#!/usr/bin/env python3
# Agente de WhatsApp de Inhouse, versión 3: en horario del equipo la IA sí contesta a los leads nuevos, hasta que una
# persona tome el chat; y plantillas de los seguimientos de 3, 7 y 14 días. Necesita la versión 2 (inhouse-v2.py).
#   sudo python3 inhouse-v3.py /opt/inhouse-agent && sudo systemctl restart inhouse-agent
#   … --seguimientos   enciende las plantillas de seguimiento (solo cuando Meta ya las aprobó)
#   … --deshacer       regresa todo a como estaba antes de la versión 3
import json, os, shutil, subprocess, sys, tempfile
args = [a for a in sys.argv[1:] if not a.startswith('--')]
raiz = args[0] if args else '/opt/inhouse-agent'
src, COPIA = os.path.join(raiz, 'src'), '.antes-v3'
if '--deshacer' in sys.argv:
    n = 0
    for d in (src, raiz):
        for f in sorted(os.listdir(d)):
            if f.endswith(COPIA): shutil.copy2(os.path.join(d, f), os.path.join(d, f[:-len(COPIA)])); n += 1
    print('Regresé %d archivos. Falta: sudo systemctl restart inhouse-agent' % n); sys.exit(0)
if not os.path.exists(os.path.join(src, 'inhouse.js')): sys.exit('✖ Primero instala la versión 2 (inhouse-v2.py). No cambié nada.')

R = {
'inhouse.js': [
  ("import { db } from './db.js';", "import { cfg } from './config.js';\nimport { db, getContact } from './db.js';"),
  ("import { horarioIA } from './horario.js';", "import { horarioIA, iaActiva } from './horario.js';"),
  ("/** ¿Una persona del equipo escribió aquí en los últimos días? */", "/** ¿Le contesta la IA ahora? Fuera del horario del equipo, siempre; en horario, solo a leads nuevos: nadie del equipo\n *  tiene el chat ni ha escrito ahí en 3 días. En cuanto una persona lo toma, la IA se hace a un lado. */\nexport const iaAtiende = (phone, t = now()) => iaActiva(t) || (cfg.nuevosEnHorario === true && !getContact(phone)?.human && !escribioEquipo(phone, 3));\n/** ¿Alguien del equipo contestó mientras la IA preparaba su respuesta? */\nexport const equipoSeAdelanto = (phone, desde) => !!db.prepare(\"SELECT 1 FROM messages WHERE phone=? AND role='assistant' AND humano IS NOT NULL AND ts >= ? LIMIT 1\").get(phone, desde);\n\n/** ¿Una persona del equipo escribió aquí en los últimos días? */"),
],
'bot.js': [
  ("import { iaActiva, atiendeEquipo } from './horario.js';", "import { iaActiva, atiendeEquipo } from './horario.js';\nimport { iaAtiende } from './inhouse.js';"),
  ("    if (!iaActiva()) return 'equipo';", "    if (!iaAtiende(id)) return 'equipo';"),
  ("  if (!iaActiva()) {\n    const c2 = getContact(id);", "  const contesta = iaAtiende(id); // en horario, a los leads nuevos les contesta la IA y el equipo también recibe el aviso\n  if (!iaActiva()) {\n    const c2 = getContact(id);"),
  ("titulo: nuevo ? 'Nuevo lead: contéstale desde el panel' :", "titulo: contesta ? 'Lead nuevo: la IA ya le contesta; tómalo desde el panel' : nuevo ? 'Nuevo lead: contéstale desde el panel' :"),
  ("    }\n    return 'equipo';\n  }\n\n  clearTimeout", "    }\n    if (!contesta) return 'equipo';\n  }\n\n  clearTimeout"),
],
'scheduler.js': [
  ("import { nombreDicho } from './inhouse.js';", "import { nombreDicho, iaAtiende } from './inhouse.js';"),
  ("  if (!iaActiva()) return; // horario del equipo: los pendientes los contesta una persona\n", ""),
  ("    if (inFlight.has(c.phone)) continue;\n    if (c.retries >= 6) {", "    if (inFlight.has(c.phone) || !iaAtiende(c.phone)) continue; // en horario del equipo, solo los leads nuevos\n    if (c.retries >= 6) {"),
  ("    if (!c.human && iaActiva()) continue;", "    if (!c.human && iaAtiende(c.phone)) continue;"),
],
'agent.js': [
  ("import { sinAsesor, clabeAjena, notaPase } from './inhouse.js';", "import { sinAsesor, clabeAjena, notaPase, equipoSeAdelanto } from './inhouse.js';\nimport { now } from './time.js';"),
  ("export async function runTurn(phone) {\n", "export async function runTurn(phone) {\n  const inicio = now();\n"),
  ("  const yaContestado = getContact(phone).respondido;\n", "  if (equipoSeAdelanto(phone, inicio)) { event(phone, 'equipo_se_adelanto'); upsertContact(phone, { pending_reply: 0 }); return null; } // que no lleguen dos respuestas\n  const yaContestado = getContact(phone).respondido;\n"),
],
}
nuevos = {}
if 'iaAtiende' in open(os.path.join(src, 'inhouse.js'), encoding='utf-8').read(): print('· La versión 3 ya estaba puesta')
else:
    for f, reps in R.items():
        p = os.path.join(src, f); s = open(p, encoding='utf-8').read()
        for a, b in reps:
            if s.count(a) != 1: sys.exit('✖ No encontré en %s: %s  (no cambié nada)' % (f, a.strip()[:90]))
            s = s.replace(a, b)
        nuevos[p] = s
pc = os.path.join(raiz, 'config.json'); antes = open(pc, encoding='utf-8').read(); c = json.loads(antes)
c.setdefault('nuevosEnHorario', True)
if '--seguimientos' in sys.argv: c['followups']['plantillas'] = ['', 'seguimiento_3_dias', 'seguimiento_7_dias', 'seguimiento_14_dias']
if c != json.loads(antes): nuevos[pc] = json.dumps(c, ensure_ascii=False, indent=2) + '\n'
if not nuevos: print('✔ Todo estaba al día: no cambié nada.'); sys.exit(0)

node = shutil.which('node') or next((x for x in (os.path.join(raiz, 'node', 'bin', 'node'), '/opt/agente-social/node/bin/node') if os.path.exists(x)), None)
if not node: sys.exit('✖ No encontré node para revisar los cambios (no cambié nada)')
with tempfile.TemporaryDirectory() as t:
    open(os.path.join(t, 'package.json'), 'w').write('{"type":"module"}')
    for p, s in nuevos.items():
        if p.endswith('.js'):
            q = os.path.join(t, os.path.basename(p)); open(q, 'w', encoding='utf-8').write(s)
            r = subprocess.run([node, '--check', q], capture_output=True, text=True)
            if r.returncode: sys.exit('✖ %s no pasó la revisión (no cambié nada):\n%s' % (os.path.basename(p), r.stderr[:600]))
for p, s in nuevos.items():
    if not os.path.exists(p + COPIA): shutil.copy2(p, p + COPIA)
    open(p, 'w', encoding='utf-8').write(s)  # conserva dueño y permisos
    print('✔ ' + os.path.relpath(p, raiz))
print('\nListo. Falta reiniciar: sudo systemctl restart inhouse-agent')
