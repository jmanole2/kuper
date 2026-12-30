#!/usr/bin/env python3
# Prueba del agente de Zero Latency en el WhatsApp real, SOLO con los celulares que se indiquen.
# Para todos los demás clientes sigue en pausa: no contesta, no marca como leído ni manda seguimientos.
#   sudo python3 /opt/agente-social/social-agent/deploy/zerolatency/prueba.py 5512345678 5587654321   (enciende o empieza de nuevo)
#   sudo python3 /opt/agente-social/social-agent/deploy/zerolatency/prueba.py --apagar
#   sudo python3 /opt/agente-social/social-agent/deploy/zerolatency/prueba.py --ver   (solo consulta: qué pasó con cada celular de prueba)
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

# Segunda mejora: el aviso del mensaje automático puede tardar o llegar ANTES que el mensaje del cliente.
R2 = {'bot.js': [
  ("(getContact(id)?.last_inbound_at || 0) < 10000)", "(getContact(id)?.last_inbound_at || 0) < 30000)"),
  ("  if (source && !c.source) fields.source = source;\n", """  if (esPrueba(id) && c.human && /^panel/.test(c.human_motivo || '') && now() - c.human_since < 5000) { // era el mensaje automático
    Object.assign(fields, { human: 0, human_motivo: null, human_since: null }); event(id, 'automatico_celular', 'llegó antes');
  }
  if (source && !c.source) fields.source = source;
"""),
]}

def parchar():
    """Revisa todo antes de escribir. True si cambió algo; se puede correr otra vez."""
    falta = ([] if 'numerosPrueba' in lee(os.path.join(DEST, 'src', 'config.js')) else [R]) + ([] if "'llegó antes'" in lee(os.path.join(DEST, 'src', 'bot.js')) else [R2])
    sale = {}
    for f, reps in [x for r in falta for x in r.items()]:
        s = sale.get(f) or lee(os.path.join(DEST, 'src', f))
        for a, b in reps:
            if 'yaRevelado(id)' in a and 'pregunta_ia' not in s: continue  # versión sin la espera de "¿eres una IA?": contesta de una vez
            if s.count(a) != 1: sys.exit('✖ El código del agente cambió en %s (no encontré: %s). No moví nada.' % (f, a.strip()[:70]))
            s = s.replace(a, b)
        sale[f] = s
    for f, s in sale.items():
        ANTES[f] = lee(os.path.join(DEST, 'src', f)); p = os.path.join(DEST, 'src', f)
        if not SOLO and not os.path.exists(p + '.antes-prueba'): shutil.copy2(p, p + '.antes-prueba')
        with open(p, 'w', encoding='utf-8') as h: h.write(s)  # conserva dueño y permisos
    return bool(sale)
ANTES = {}
def deshacer():
    for f, s in ANTES.items():
        with open(os.path.join(DEST, 'src', f), 'w', encoding='utf-8') as h: h.write(s)
def salud(puerto):
    for _ in range(20):
        time.sleep(1)
        try: return json.load(urllib.request.urlopen('http://127.0.0.1:%s/health' % puerto, timeout=3))
        except Exception: pass

if SOLO: parchar(); sys.exit(0)
def ver():
    """Solo consulta. No imprime llaves ni lo que escribieron los clientes; los números salen con sus últimos 4 dígitos."""
    import sqlite3
    env = lee(os.path.join(DEST, '.env')); m = re.search(r'^AGENTE_PRUEBA_NUMEROS=(.*)$', env, re.M); nums = [x for x in (m.group(1) if m else '').split(',') if x]
    secretos = [v.strip() for v in re.findall(r'^[A-Z0-9_]*(?:KEY|TOKEN|SECRET)[A-Z0-9_]*=(.+)$', env, re.M) if len(v.strip()) > 7]
    def limpio(t):
        for x in secretos: t = t.replace(x, '…')
        t = re.sub(r'\b(?:EAA|AIza|sk-|Bearer )\S+', '…', t)
        return re.sub(r'\d{6,}(\d{4})', r'…\1', t)
    hora = lambda ms: time.strftime('%H:%M:%S', time.gmtime(ms / 1000 - 6 * 3600)) if ms else 'nunca'
    print('Mejora instalada: %s · celulares de prueba: %s' % ('sí' if 'numerosPrueba' in lee(os.path.join(DEST, 'src', 'config.js')) else 'NO', ', '.join('…' + n[-4:] for n in nums) or 'NINGUNO'))
    try: print('Estado:', json.dumps(json.load(urllib.request.urlopen('http://127.0.0.1:%s/health' % re.search(r'^PORT=(\d+)', env, re.M).group(1), timeout=5))))
    except Exception as e: print('✖ El agente no responde:', e)
    print('Encendido desde:', corre('systemctl', 'show', SERVICIO, '-p', 'ActiveEnterTimestamp', '--value').stdout.strip())
    m = re.search(r'^DB_PATH=(.+)$', env, re.M); ruta = os.path.join(DEST, m.group(1).strip() if m else 'data/agent.sqlite')
    if not os.path.exists(ruta): ruta = next((os.path.join(DEST, 'data', f) for f in os.listdir(os.path.join(DEST, 'data')) if re.search(r'\.(sqlite|db)$', f)), ruta)
    d = sqlite3.connect('file:%s?mode=ro' % ruta, uri=True); d.row_factory = sqlite3.Row
    for n in nums:
        cs = d.execute('SELECT * FROM contacts WHERE substr(phone, -10) = ?', (n,)).fetchall()
        if not cs: print('\n…%s: al agente no le ha llegado ningún mensaje de este celular' % n[-4:])
        for c in cs:
            print('\n…%s · atiende %s%s · pendiente %s · reintentos %s · último mensaje suyo %s' % (n[-4:], 'UNA PERSONA' if c['human'] else 'el agente', ' (%s)' % c['human_motivo'] if c['human'] else '', c['pending_reply'], c['retries'], hora(c['last_inbound_at'])))
            filas = [(r['ts'], 'mensaje ' + ('del cliente' if r['role'] == 'user' else 'de ' + (r['humano'] or 'agente'))) for r in d.execute('SELECT role, humano, ts FROM messages WHERE phone = ? ORDER BY id DESC LIMIT 8', (c['phone'],))]
            filas += [(r['ts'], '%s%s' % (r['type'], ': ' + limpio(str(r['detail']))[:220] if r['detail'] and 'error' in r['type'] else '')) for r in d.execute('SELECT * FROM events WHERE phone = ? ORDER BY ts DESC LIMIT 10', (c['phone'],))]
            for t, x in sorted(filas)[-14:]: print('   %s  %s' % (hora(t), x))
    print('\nErrores recientes del agente:')
    ls = [l for l in corre('journalctl', '-u', SERVICIO, '--since', '40 minutes ago', '--no-pager', '-o', 'cat').stdout.splitlines() if re.search(r'error|falla|inválid|\[turno|\[inbound|\[eco|\[prueba|\[llm|\[agente|Meta|40\d|42\d|50\d', l, re.I) and 'history]' not in l]
    print('\n'.join('   ' + limpio(l)[:260] for l in ls[-15:]) or '   ninguno')
if '--ver' in sys.argv: ver(); sys.exit(0)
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
