#!/usr/bin/env python3
# Instala el agente de WhatsApp de Zero Latency CDMX en una carpeta nueva, usando el código base que ya está en el servidor.
#   sudo python3 /opt/agente-social/social-agent/deploy/zerolatency/instalar.py
# - Copia SOLO el código (nunca conversaciones, contactos ni llaves de WhatsApp de otro cliente). El agente base no se toca.
# - Queda EN PAUSA (AGENTE_PAUSADO=1) y sin número conectado: solo contesta en "Probar agente" del panel.
# - Se puede correr otra vez: actualiza el código y conserva .env y data/. Si algo falla, deja la versión anterior.
# Pruebas locales: --base <carpeta> --destino <carpeta> --solo-codigo
import json, os, re, secrets, shutil, socket, subprocess, sys, time, urllib.request
def arg(n, d): return sys.argv[sys.argv.index(n) + 1] if n in sys.argv else d
AQUI = os.path.dirname(os.path.abspath(__file__)); PANEL = os.path.dirname(os.path.dirname(AQUI))
BASE = arg('--base', '/opt/inhouse-agent'); DEST = arg('--destino', '/opt/zerolatency-agent')
SOLO = '--solo-codigo' in sys.argv; SERVICIO = 'zerolatency-agent'; USUARIO = 'zerolatency'; NUEVO = DEST + '.nuevo'
def alto(m): shutil.rmtree(NUEVO, ignore_errors=True); sys.exit('✖ ' + m)
def corre(*a, **k): return subprocess.run(a, capture_output=True, text=True, **k)
def lee(p): return open(p, encoding='utf-8').read()
def escribe(p, s): open(p, 'w', encoding='utf-8').write(s)

if not os.path.isfile(os.path.join(BASE, 'src', 'agent.js')): sys.exit('✖ No encontré el agente base en ' + BASE)
if not SOLO and os.geteuid() != 0: sys.exit('✖ Córrelo con sudo')
if os.path.exists(DEST) and not os.path.isfile(os.path.join(DEST, '.zerolatency')): sys.exit('✖ %s ya existe y no la hizo este instalador: no la toco.' % DEST)

# 1. Código base → carpeta nueva, con las mejoras v2 y v3 si al base le faltan
shutil.rmtree(NUEVO, ignore_errors=True); os.makedirs(NUEVO)
shutil.copytree(os.path.join(BASE, 'src'), os.path.join(NUEVO, 'src'), ignore=shutil.ignore_patterns('*.antes-*', '*.bak*', '*.sqlite*'))
for f in ('package.json', 'package-lock.json', 'config.json', 'prompt.md'):
    if os.path.exists(os.path.join(BASE, f)): shutil.copy2(os.path.join(BASE, f), NUEVO)
if not os.path.isdir(os.path.join(BASE, 'node_modules')): alto('El agente base no tiene node_modules')
shutil.copytree(os.path.join(BASE, 'node_modules'), os.path.join(NUEVO, 'node_modules'), symlinks=True)
for v in ('v2', 'v3'):
    r = corre(sys.executable, os.path.join(PANEL, 'deploy', 'parches', 'inhouse-%s.py' % v), NUEVO)
    if r.returncode: alto('La mejora %s no entró en la copia: %s' % (v, (r.stderr or r.stdout)[-400:]))
for d, _, fs in os.walk(os.path.join(NUEVO, 'src')):
    for f in fs:
        if '.antes-' in f: os.remove(os.path.join(d, f))
for f in os.listdir(NUEVO):
    if '.antes-' in f: os.remove(os.path.join(NUEVO, f))

# 2. Lo propio de Zero Latency
for f in ('config.json', 'prompt.md'): shutil.copyfile(os.path.join(AQUI, f), os.path.join(NUEVO, f))
shutil.copyfile(os.path.join(AQUI, 'zl.js'), os.path.join(NUEVO, 'src', 'zl.js'))
R = {
 'tools.js': [
  ("import { nombreDicho, nombreEscrito, notaPase } from './inhouse.js';", "import { nombreDicho, nombreEscrito, notaPase } from './inhouse.js';\nimport { horariosZL, LINK } from './zl.js';"),
  ("export const TOOLS = [\n", """export const TOOLS = [
  T('horarios_zero_latency',
    'Horarios con lugar y precio de lista EN VIVO de la arena de Zero Latency y de Jumanji para un día. Úsala SIEMPRE antes de decir si hay lugar o de ofrecer una hora. No sirve para Hero Zone, simulador F1, arcade ni Mega Run.',
    { fecha: { type: 'string', description: 'Día, YYYY-MM-DD' }, personas: { type: 'number', description: 'Cuántos van a jugar' },
      experiencia: { type: 'string', description: 'Juego o duración, p. ej. "Jumanji", "Far Cry VR" o "30 minutos"; vacío para ver todo lo de ese día' },
      hora: { type: 'string', description: 'Hora que prefiere, HH:mm en 24 horas; vacío si no la dijo' } }, ['fecha', 'personas']),
  T('enviar_link_reserva',
    'Manda el botón para reservar y pagar en línea la arena de Zero Latency o Jumanji. Úsala cuando ya quiera reservar o pida el link. NUNCA para Hero Zone, Mega Run, eventos ni grupos de más de 8.',
    { experiencia: { type: 'string', description: 'Qué va a reservar' }, detalle: { type: 'string', description: 'Día, hora y cuántos van, si lo dijo' } }),
"""),
  ("      case 'consultar_disponibilidad': {", """      case 'horarios_zero_latency':
        return await horariosZL({ fecha: args.fecha, personas: args.personas, experiencia: short(args.experiencia, 60), hora: short(args.hora, 5) });

      case 'enviar_link_reserva': {
        if (/hero|mega|evento|cumple/i.test(`${args.experiencia || ''}`)) return { ok: false, error: 'no_es_en_linea', nota: 'Eso no se reserva en el link: toma los datos y pásalo con escalar_humano.' };
        despues(ctx, { body: 'Elige aquí el día, la hora y cuántos van 🎮', label: 'Reservar', url: LINK });
        const c = getContact(phone), que = [short(args.experiencia, 60), short(args.detalle, 80)].filter(Boolean).join(' · ');
        event(phone, 'link_reserva', que);
        panelLead(phone, { nombre: c?.name, estado: 'conversacion', nota: ['Recibió el link para reservar', que].filter(Boolean).join(': ') });
        return { ok: true, nota: 'Después de tu mensaje se manda el botón para reservar. Di en una o dos líneas qué elegir ahí (experiencia, día y hora). NO digas que ya quedó reservado: queda hasta que paga en el link.' };
      }

      case 'consultar_disponibilidad': {"""),
 ],
 'agent.js': [
  ("const CONSULTAN = new Set([", "const CONSULTAN = new Set(['horarios_zero_latency', "),
  ("const SOLO_LECTURA = new Set([", "const SOLO_LECTURA = new Set(['horarios_zero_latency', "),
  ("'Los datos de pago te los confirma el encargado de administración.'", "'Los datos de pago te los confirma alguien del equipo.'"),
 ],
 'prompt.js': [
  ("NO le preguntes qué busca ni le ofrezcas oficinas o salas. Pásalo de inmediato con escalar_humano (motivo \"Cliente en la puerta\" más la sede, si la dijo) y contesta UNA sola línea; si no dijo la sede, pregúntasela.", "NO le preguntes qué busca ni le ofrezcas juegos. Pásalo de inmediato con escalar_humano (motivo \"Cliente en la puerta\") y contesta UNA sola línea."),
  ("di que el encargado le escribe y pásalo.", "di que alguien del equipo le escribe y pásalo."),
 ],
 'conocimiento.js': [
  ("la disponibilidad sale siempre de consultar_disponibilidad y nunca confirmas pagos ni apartas oficinas:", "la disponibilidad sale siempre de horarios_zero_latency y nunca confirmas pagos ni reservas:"),
 ],
 'whatsapp.js': [("di que el encargado del área lo revisa", "di que alguien del equipo lo revisa")],
 'bot.js': [("di que el encargado del área lo revisa", "di que alguien del equipo lo revisa")],
 'inhouse.js': [
  ("'el encargado del área te escribe en un momento'", "'alguien del equipo te escribe en un momento'"),
  ("`tomamos nota y el encargado del área te escribe ${e.cuando} a primera hora`", "`tomamos nota y alguien del equipo te escribe ${e.cuando} en cuanto abramos`"),
  (" Si no ha dicho la sede, pregúntasela.", ""),
  (" (nombra al encargado que toca: de reservas, de eventos, de oficinas, de domicilio fiscal o de administración)", ""),
 ],
}
for f, reps in R.items():
    p = os.path.join(NUEVO, 'src', f); s = lee(p)
    for a, b in reps:
        if s.count(a) != 1: alto('El código base cambió en %s (no encontré: %s). No instalé nada.' % (f, a.strip()[:80]))
        s = s.replace(a, b)
    escribe(p, s)
# "asesor" → "encargado" fue pedido de otro cliente: aquí el texto sale como está.
p = os.path.join(NUEVO, 'src', 'inhouse.js'); s = lee(p)
s, n = re.subn(r"export const sinAsesor = \(t\) => String\(t \|\| ''\)\n(?:  \..*\n)+", "export const sinAsesor = (t) => String(t || '');\n", s)
if n != 1: alto('El código base cambió en inhouse.js (sinAsesor). No instalé nada.')
escribe(p, s)
r = corre(sys.executable, os.path.join(AQUI, 'prueba.py'), '--solo-codigo', NUEVO)  # contestar solo a celulares de prueba
if r.returncode: alto(r.stderr.strip() or 'No entró el modo de prueba')
escribe(os.path.join(NUEVO, '.zerolatency'), 'Hecho por deploy/zerolatency/instalar.py\n')

# 3. Revisión: todo compila y el agente ve sus herramientas, con el mismo node del agente base
def prop(serv, k): return corre('systemctl', 'show', serv, '-p', k, '--value').stdout.strip() if shutil.which('systemctl') else ''
m = re.search(r'path=(\S+)', prop('inhouse-agent', 'ExecStart')); node = m.group(1) if m and 'node' in m.group(1) else shutil.which('node') or '/opt/agente-social/node/bin/node'
if not os.path.exists(node): alto('No encontré node')
for f in sorted(os.listdir(os.path.join(NUEVO, 'src'))):
    if f.endswith('.js'):
        r = corre(node, '--check', os.path.join(NUEVO, 'src', f))
        if r.returncode: alto('%s no pasó la revisión:\n%s' % (f, r.stderr[:500]))
r = corre(node, '--input-type=module', '-e', "const {TOOLS}=await import('./src/tools.js');const {cfg}=await import('./src/config.js');console.log(TOOLS.map(t=>t.function.name).filter(n=>!cfg.herramientas_apagadas.includes(n)).join(','));process.exit(0)", cwd=NUEVO, env={'PATH': os.environ.get('PATH', ''), 'DB_MEMORY': '1'})
if r.returncode or 'horarios_zero_latency' not in r.stdout: alto('El agente no arrancó en la revisión:\n' + r.stderr[-600:])
print('✔ Código listo · herramientas: ' + r.stdout.strip())
if SOLO:
    if os.path.exists(DEST): shutil.rmtree(DEST)
    os.rename(NUEVO, DEST); print('✔ ' + DEST); sys.exit(0)

# 4. Marca en el panel (crea o actualiza; no pisa lo que ya editaron ahí)
def env_de(p):
    d = {}
    if os.path.exists(p):
        for l in lee(p).splitlines():
            m = re.match(r'\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$', l)
            if m: d[m.group(1)] = m.group(2)
    return d
viejo = env_de(os.path.join(DEST, '.env')); puerto = viejo.get('PORT')
if not puerto:
    for x in range(3430, 3480):
        with socket.socket() as k:
            if k.connect_ex(('127.0.0.1', x)) != 0: puerto = str(x); break
r = corre('sudo', '-u', 'agente', '/opt/agente-social/node/bin/node', '--env-file=.env', 'scripts/zerolatency.js', '--puerto', puerto, cwd=PANEL)
if r.returncode: alto('No pude crear la marca en el panel: ' + r.stderr[-400:])
alta = json.loads(r.stdout.strip().splitlines()[-1])

# 5. .env: solo las llaves de la IA se toman del agente base (sin mostrarlas); nada de su WhatsApp ni de su panel
if not viejo:
    b = env_de(os.path.join(BASE, '.env'))
    IA = ('ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL', 'LLM_FALLBACKS', 'LLM_REASONING', 'LLM_ORDEN', 'LLM_MAX_TOKENS', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_REASONING', 'TRANSCRIBE_MODEL', 'OPENAI_API_KEY', 'WHATSAPP_APP_SECRET', 'GRAPH_VERSION')
    viejo = {k: b[k] for k in IA if b.get(k)}
    viejo.update(PORT=puerto, HOST='127.0.0.1', AGENTE_PAUSADO='1', WHATSAPP_VERIFY_TOKEN=secrets.token_hex(16), ADMIN_TOKEN=secrets.token_hex(24))
viejo.update(PANEL_URL=alta['panel_url'], PANEL_API_KEY=alta['api_key'], PANEL_SLUG=alta['slug'])
if not any(viejo.get(k) for k in ('ANTHROPIC_API_KEY', 'LLM_API_KEY', 'GEMINI_API_KEY')): alto('El agente base no tiene llave de IA en su .env')

# 6. Poner en su lugar y arrancar
if corre('id', USUARIO).returncode: corre('useradd', '--system', '--home-dir', DEST, '--shell', '/usr/sbin/nologin', USUARIO)
os.makedirs(os.path.join(NUEVO, 'data'), exist_ok=True)
corre('systemctl', 'stop', SERVICIO)
if os.path.isdir(os.path.join(DEST, 'data')): shutil.rmtree(os.path.join(NUEVO, 'data')); shutil.copytree(os.path.join(DEST, 'data'), os.path.join(NUEVO, 'data'))
fd = os.open(os.path.join(NUEVO, '.env'), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, 'w') as f: f.write(''.join('%s=%s\n' % kv for kv in viejo.items()))
if corre('sudo', '-u', USUARIO, node, '--version').returncode: USUARIO = prop('inhouse-agent', 'User') or 'agente'  # node vive en una carpeta privada
corre('chown', '-R', USUARIO + ':', NUEVO); os.chmod(NUEVO, 0o750)
previo = DEST + '.anterior'; shutil.rmtree(previo, ignore_errors=True)
if os.path.exists(DEST): os.rename(DEST, previo)
os.rename(NUEVO, DEST)
escribe('/etc/systemd/system/%s.service' % SERVICIO, f'''[Unit]
Description=Agente de WhatsApp de Zero Latency CDMX
After=network-online.target
[Service]
User={USUARIO}
WorkingDirectory={DEST}
ExecStart={node} src/server.js
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths={DEST}/data
[Install]
WantedBy=multi-user.target
''')
corre('systemctl', 'daemon-reload'); corre('systemctl', 'enable', SERVICIO); corre('systemctl', 'start', SERVICIO)
salud = None
for _ in range(20):
    time.sleep(1)
    try: salud = json.load(urllib.request.urlopen('http://127.0.0.1:%s/health' % puerto, timeout=3)); break
    except Exception: pass
if not salud:
    print(corre('journalctl', '-u', SERVICIO, '-n', '25', '--no-pager', '-o', 'cat').stdout[-1800:])
    if os.path.exists(previo):
        corre('systemctl', 'stop', SERVICIO); shutil.rmtree(DEST + '.fallo', ignore_errors=True); os.rename(DEST, DEST + '.fallo'); os.rename(previo, DEST); corre('systemctl', 'start', SERVICIO); sys.exit('✖ La versión nueva no arrancó: regresé a la anterior.')
    sys.exit('✖ No arrancó. Mándame lo que salió arriba.')
print('✔ Agente encendido en este servidor (puerto %s) · %s · WhatsApp %s' % (puerto, 'EN PAUSA' if salud.get('pausado') else 'OJO: SIN PAUSA', 'conectado' if salud.get('live') else 'sin conectar'))
print('✔ Marca en el panel: %s (%s)' % (alta['nombre'], alta['estado']))
print('\nPruébalo aquí: ' + alta['probar'])
