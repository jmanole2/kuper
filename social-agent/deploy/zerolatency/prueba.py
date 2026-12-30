#!/usr/bin/env python3
# Prueba del agente de Zero Latency en el WhatsApp real, SOLO con los celulares que se indiquen.
# Para todos los demás clientes sigue en pausa: no contesta, no marca como leído ni manda seguimientos.
#   sudo python3 /opt/agente-social/social-agent/deploy/zerolatency/prueba.py 5512345678 5587654321   (enciende o empieza de nuevo)
#   sudo python3 /opt/agente-social/social-agent/deploy/zerolatency/prueba.py --apagar
# Lo usa también instalar.py (--solo-codigo <carpeta>) para que una reinstalación no pierda esta mejora.
import json, os, re, shutil, subprocess, sys, time, urllib.request
SERVICIO = 'zerolatency-agent'; DEST = '/opt/zerolatency-agent'
SOLO = '--solo-codigo' in sys.argv
if SOLO: DEST = sys.argv[sys.argv.index('--solo-codigo') + 1]
def lee(p): return open(p, encoding='utf-8').read()
def corre(*a): return subprocess.run(a, capture_output=True, text=True)

R = {
 'config.js': [
  ("  pausado: env.AGENTE_PAUSADO === '1',", "  pausado: env.AGENTE_PAUSADO === '1',\n  // Con el agente en pausa, solo les contesta a estos celulares (10 dígitos, separados por coma).\n  numerosPrueba: String(env.AGENTE_PRUEBA_NUMEROS || '').split(',').map((x) => x.replace(/\\D/g, '').slice(-10)).filter((x) => x.length === 10),"),
 ],
 'conocimiento.js': [
  ("export const enPausa = () => cfg.pausado || conocimiento().pausado === true;", """export const enPausa = () => cfg.pausado || conocimiento().pausado === true;
/** ¿Es un celular de prueba? Solo cuenta mientras el agente está en pausa por .env; el botón de pausa del panel los calla también. */
export const esPrueba = (id) => cfg.pausado && conocimiento().pausado !== true && /^wa:/.test(String(id)) && cfg.numerosPrueba.includes(String(id).replace(/\\D/g, '').slice(-10));
export const enPausaPara = (id) => enPausa() && !esPrueba(id);"""),
 ],
 'bot.js': [
  ("import { enPausa } from './conocimiento.js';", "import { enPausaPara, esPrueba } from './conocimiento.js';"),
  ("  if (enPausa()) { upsertContact(id, { pending_reply: 0 }); return Promise.resolve('pausado'); }", "  if (enPausaPara(id)) { upsertContact(id, { pending_reply: 0 }); return Promise.resolve('pausado'); }"),
  ("  markReadTyping(id, msgId).catch(() => {});", "  if (!enPausaPara(id)) markReadTyping(id, msgId).catch(() => {});"),
  ("  if (enPausa()) {\n", "  if (enPausaPara(id)) {\n"),
  ("const espera = equipoAhora().dentro && !yaRevelado(id);", "const espera = equipoAhora().dentro && !yaRevelado(id) && !esPrueba(id);"),
  ("  if (msgId && !markSeen(msgId)) return 'duplicado';\n  clearTimeout(timers.get(id)); timers.delete(id);", """  if (msgId && !markSeen(msgId)) return 'duplicado';
  // Prueba: el mensaje automático de su WhatsApp sale en segundos y no es una persona; no calla al agente.
  if (esPrueba(id) && now() - (getContact(id)?.last_inbound_at || 0) < 10000) { addMessage(id, 'assistant', text); event(id, 'automatico_celular'); return 'automatico'; }
  clearTimeout(timers.get(id)); timers.delete(id);"""),
 ],
 'scheduler.js': [
  ("import { enPausa, refrescar } from './conocimiento.js';", "import { enPausa, esPrueba, refrescar } from './conocimiento.js';"),
  ("  if (enPausa()) return; // agente en pausa", """  if (enPausa()) { // celulares de prueba: solo se reintenta si falló la IA
    for (const c of db.prepare('SELECT phone FROM contacts WHERE pending_reply = 1 AND human = 0 AND retries BETWEEN 1 AND 3').all()) {
      if (esPrueba(c.phone) && !inFlight.has(c.phone)) await runTurn(c.phone).catch((e) => { console.error('[prueba]', e.message); db.prepare('UPDATE contacts SET retries = retries + 1 WHERE phone = ?').run(c.phone); });
    }
  }
  if (enPausa()) return; // agente en pausa"""),
 ],
 'server.js': [
  ("import { enPausa } from './conocimiento.js';", "import { enPausa, esPrueba } from './conocimiento.js';"),
  ("pausado: enPausa(), live:", "pausado: enPausa(), prueba: cfg.pausado ? cfg.numerosPrueba.length : 0, live:"),
  ("startScheduler();\n", """// Prueba: al arrancar, esos chats quedan libres para el agente (aunque antes los haya tomado una persona).
for (const c of db.prepare('SELECT phone FROM contacts WHERE human = 1').all()) if (esPrueba(c.phone)) upsertContact(c.phone, { human: 0, human_motivo: null, human_since: null, stage: 'conversando' });
startScheduler();
"""),
 ],
}

def parchar():
    """Revisa todo antes de escribir. True si cambió algo; se puede correr otra vez."""
    if 'numerosPrueba' in lee(os.path.join(DEST, 'src', 'config.js')): return False
    sale = {}
    for f, reps in R.items():
        s = lee(os.path.join(DEST, 'src', f))
        for a, b in reps:
            if s.count(a) != 1: sys.exit('✖ El código del agente cambió en %s (no encontré: %s). No moví nada.' % (f, a.strip()[:70]))
            s = s.replace(a, b)
        sale[f] = s
    for f, s in sale.items():
        p = os.path.join(DEST, 'src', f)
        if not SOLO: shutil.copy2(p, p + '.antes-prueba')
        with open(p, 'w', encoding='utf-8') as h: h.write(s)  # conserva dueño y permisos
    return True
def deshacer():
    for f in R:
        p = os.path.join(DEST, 'src', f)
        with open(p, 'w', encoding='utf-8') as h: h.write(lee(p + '.antes-prueba'))
def salud(puerto):
    for _ in range(20):
        time.sleep(1)
        try: return json.load(urllib.request.urlopen('http://127.0.0.1:%s/health' % puerto, timeout=3))
        except Exception: pass

if SOLO: parchar(); sys.exit(0)
apagar = '--apagar' in sys.argv
nums = [re.sub(r'\D', '', x)[-10:] for x in re.split(r'[,\s]+', ' '.join(a for a in sys.argv[1:] if not a.startswith('--'))) if x]
if not apagar and (not nums or any(len(n) != 10 for n in nums)): sys.exit('✖ Escribe los celulares de prueba a 10 dígitos, separados por espacio.')
if len(nums) > 10: sys.exit('✖ Máximo 10 celulares de prueba.')
if os.geteuid() != 0: sys.exit('✖ Córrelo con sudo')
env = os.path.join(DEST, '.env'); antes = lee(env)
if not re.search(r'^AGENTE_PAUSADO=1\s*$', antes, re.M): sys.exit('✖ El agente NO está en pausa en su .env: no hice nada. Avísale a Claude antes de seguir.')
puerto = re.search(r'^PORT=(\d+)', antes, re.M).group(1)
s = re.sub(r'^AGENTE_PRUEBA_NUMEROS=.*\n?', '', antes, flags=re.M).rstrip('\n') + '\n'
if not apagar: s += 'AGENTE_PRUEBA_NUMEROS=%s\n' % ','.join(dict.fromkeys(nums))
nuevo = parchar()
with open(env, 'w', encoding='utf-8') as h: h.write(s)
corre('systemctl', 'restart', SERVICIO); h = salud(puerto)
if not h or not h.get('pausado') or h.get('prueba') != (0 if apagar else len(set(nums))):
    with open(env, 'w', encoding='utf-8') as f: f.write(antes)
    if nuevo: deshacer()
    corre('systemctl', 'restart', SERVICIO); ok = salud(puerto)
    print(corre('journalctl', '-u', SERVICIO, '-n', '15', '--no-pager', '-o', 'cat').stdout[-1200:])
    sys.exit('✖ No quedó. Regresé todo a como estaba (%s).' % ('agente encendido y en pausa' if ok and ok.get('pausado') else 'OJO: revisa el servicio'))
if apagar: print('✔ Prueba apagada: el agente está en pausa para todos.')
else: print('✔ Prueba encendida para %d celular(es): %s\n✔ Para todos los demás clientes sigue EN PAUSA · WhatsApp %s' % (h['prueba'], ', '.join('…' + n[-4:] for n in dict.fromkeys(nums)), 'conectado' if h.get('live') else 'SIN conectar'))
