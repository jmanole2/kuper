#!/usr/bin/env python3
# Junta en un archivo el código del agente de Inhouse para poder preparar el siguiente cambio. SOLO LEE.
# Tapa claves, correos y teléfonos, y no incluye conversaciones.   sudo python3 inhouse-leer.py [/opt/inhouse-agent] [salida]
import glob, json, os, re, sqlite3, subprocess, sys
raiz = sys.argv[1] if len(sys.argv) > 1 else '/opt/inhouse-agent'
salida = sys.argv[2] if len(sys.argv) > 2 else '/root/inhouse-para-claude.txt'
SECRETO = re.compile(r'token|secret|clave|passw|contrase|api_?key|credential|authorization', re.I)
def tapar(s):
    s = re.sub(r'\b(EAA|sk-|pat|key|AIza|ya29\.|ghp_|xox)[A-Za-z0-9_.\-]{16,}', '***', s)
    s = re.sub(r'\b[A-Za-z0-9_\-]{40,}\b', '***', s)
    s = re.sub(r'[\w.+\-]+@[\w\-]+\.[\w.]+', '***@***', s)
    return re.sub(r'(?<!\d)\+?\d[\d ]{8,20}\d(?!\d)', lambda m: '***' + re.sub(r'\D', '', m.group())[-2:], s)
def limpiar(v, k=''):
    if isinstance(v, dict): return {a: limpiar(b, a) for a, b in v.items()}
    if isinstance(v, list): return [limpiar(x, k) for x in v]
    return '***' if SECRETO.search(k) and isinstance(v, str) and v else v
out = []
def mete(t, s): out.append('\n######## ' + t + '\n' + s.rstrip() + '\n')
for f in sorted(glob.glob(os.path.join(raiz, 'src', '*.js'))): mete('src/' + os.path.basename(f), tapar(open(f, encoding='utf-8').read()))
for f in ('prompt.md', 'conocimiento-inhouse.md'):
    p = os.path.join(raiz, f)
    if os.path.exists(p): mete(f, tapar(open(p, encoding='utf-8').read()))
p = os.path.join(raiz, 'config.json')
if os.path.exists(p):
    try: mete('config.json', tapar(json.dumps(limpiar(json.load(open(p, encoding='utf-8'))), ensure_ascii=False, indent=1)))
    except ValueError: mete('config.json', '(no se pudo leer)')
# Por qué sale "Déjame revisarlo con el equipo": tipos de evento de ese contacto alrededor de cada caso (sin textos ni teléfonos).
FRASE = '%revisarlo con el equipo%'
for f in [x for e in ('db', 'sqlite', 'sqlite3') for x in glob.glob(os.path.join(raiz, 'data', '*.' + e))]:
    try:
        g = sqlite3.connect('file:' + f + '?mode=ro', uri=True)
        if not g.execute("SELECT 1 FROM sqlite_master WHERE name='messages'").fetchone(): continue
        filas = g.execute("SELECT phone, ts FROM messages WHERE role='assistant' AND content LIKE ? ORDER BY id DESC LIMIT 20", (FRASE,)).fetchall()
        r = ['%d casos' % len(filas)]
        for tel, ts in filas:
            prev = g.execute("SELECT content FROM messages WHERE phone=? AND role='user' AND ts <= ? ORDER BY id DESC LIMIT 1", (tel, ts)).fetchone()
            ev = g.execute('SELECT type, ts FROM events WHERE phone=? AND ts BETWEEN ? AND ? ORDER BY ts', (tel, ts - 600000, ts + 60000)).fetchall()
            t = (prev[0] if prev else '')
            tipo = re.match(r'\[[^\]]{1,30}\]', t)
            r.append('ts %s · mensaje previo: %s, %d letras · eventos: %s' % (ts, tipo.group() if tipo else 'texto', len(t), ', '.join('%s(%+ds)' % (a, (b - ts) // 1000) for a, b in ev) or 'ninguno'))
        mete('casos de la respuesta automática', '\n'.join(r))
        mete('eventos de 14 días', '\n'.join('%s: %d' % x for x in g.execute("SELECT type, COUNT(*) FROM events WHERE ts >= (SELECT MAX(ts) FROM events) - 1209600000 GROUP BY type ORDER BY 2 DESC")))
    except sqlite3.Error as e: mete('base de datos', str(e))
j = subprocess.run(['journalctl', '-u', 'inhouse-agent', '--since', '7 days ago', '--no-pager', '-o', 'cat'], capture_output=True, text=True, errors='replace')
errores = {}
for l in j.stdout.splitlines():
    if re.search(r'error|fail|timeout|limit|4\d\d|5\d\d|\[agent|\[llm|modelo', l, re.I):
        k = tapar(l)[:180]; errores[k] = errores.get(k, 0) + 1
mete('errores de 7 días', '\n'.join('%d× %s' % (n, l) for l, n in sorted(errores.items(), key=lambda x: -x[1])[:50]) or 'ninguno')
with open(salida, 'w', encoding='utf-8') as h: h.write(''.join(out))
os.chmod(salida, 0o600)
print('✔ Listo: %s (%d KB)' % (salida, os.path.getsize(salida) // 1024))
