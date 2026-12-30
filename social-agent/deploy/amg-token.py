#!/usr/bin/env python3
# AMG: cada agente contesta Messenger e Instagram con la app de Meta que tiene aprobado ese canal (scripts/amg-token-dm.js elige y prueba).
# Pide tokens nuevos ocultos (o Enter para usar los guardados), actualiza el panel y cada agente, y si uno no arranca regresa lo anterior.
# Nunca imprime tokens. Copias: .env.antes-token y src/meta.js.antes-dos-apps.
#   sudo python3 /opt/agente-social/social-agent/deploy/amg-token.py   (--todas: también cambia la app principal de Fat Bastard, cuando Meta ya contestó la revisión)
import getpass, json, os, re, shutil, subprocess, sys, time, urllib.request
PANEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); NODE = '/opt/agente-social/node/bin/node'
MARCA = '// dos-apps'
def corre(*a): return subprocess.run(a, capture_output=True, text=True).stdout
def agente(puerto):
    """(servicio, .env, meta.js) del agente que escucha en ese puerto."""
    m = re.search(r'pid=(\d+)', corre('ss', '-ltnpH', 'sport = :%d' % puerto))
    if not m: return None, None, None
    pid = m.group(1); u = re.search(r'/([^/\n]+\.service)', open('/proc/%s/cgroup' % pid).read()); cwd = os.readlink('/proc/%s/cwd' % pid)
    if not u: return None, None, None
    envs = re.findall(r'(/\S+?)(?: \(|$)', corre('systemctl', 'show', u.group(1), '-p', 'EnvironmentFiles', '--value'), re.M) + [os.path.join(cwd, '.env')]
    env = next((e for e in envs if os.path.isfile(e) and re.search(r'^META_PAGE_TOKEN=', open(e).read(), re.M)), None)
    dirs = [cwd] + [os.path.dirname(a) for a in open('/proc/%s/cmdline' % pid).read().split('\0') if a.startswith('/') and a.endswith('.js')]
    js = next((p for d in dirs for p in (os.path.join(d, 'src/meta.js'), os.path.join(d, 'meta.js')) if os.path.isfile(p)), None)
    return u.group(1), env, js
def dos_apps(s):
    """meta.js que elige el token según el canal; None si el código no es el esperado. Meta rechaza sin enviar, así que probar el otro no duplica."""
    if MARCA in s: return con_respaldo(s)
    a, b, c = 'async function realTransport(payload) {', 'Bearer ${cfg.meta.pageToken}', 'if (!m.sender?.id) continue;'
    if not all(s.count(x) == 1 for x in (a, b, c)): return None
    nuevo = MARCA + ''': Messenger e Instagram pueden ir con tokens de apps distintas (META_PAGE_TOKEN y META_IG_TOKEN).
const tokenIg = process.env.META_IG_TOKEN || '', canalDe = new Map();
async function realTransport(payload) {
  const id = String(payload.recipient?.id || ''), fb = cfg.meta.pageToken;
  if (!tokenIg || tokenIg === fb) return enviarCon(payload, fb);
  const orden = canalDe.get(id) === 'ig' ? ['ig', 'fb'] : ['fb', 'ig'];
  try { return await enviarCon(payload, orden[0] === 'ig' ? tokenIg : fb); } catch (e) {
    if (canalDe.has(id) || !/^Meta 4\\d\\d/.test(e.message)) throw e;
    const r = await enviarCon(payload, orden[1] === 'ig' ? tokenIg : fb); canalDe.set(id, orden[1]); return r;
  }
}
async function enviarCon(payload, token) {'''
    return con_respaldo(s.replace(a, nuevo).replace(b, 'Bearer ${token}').replace(c, c + ' canalDe.set(String(m.sender.id), platform);'))
def con_respaldo(s):
    """Messenger: si Meta rechaza a la app principal por permiso, contesta con el token de la app propia del grupo (META_PAGE_TOKEN_2)."""
    a = 'async function enviarCon(payload, token) {'
    if 'META_PAGE_TOKEN_2' in s: return s
    if s.count(a) != 1: return None
    return s.replace(a, a + '''
  const otro = process.env.META_PAGE_TOKEN_2 || '';
  try { return await enviarUno(payload, token); } catch (e) {
    if (!otro || token !== cfg.meta.pageToken || canalDe.get(String(payload.recipient?.id || '')) === 'ig' || !/^Meta 4\\d\\d.*(\\(#(10|200|230)\\)|"code":(10|200|230)\\b)/s.test(e.message)) throw e;
    try { return await enviarUno(payload, otro); } catch (e2) { throw new Error(`${e.message} · respaldo: ${e2.message}`); }
  }
}
async function enviarUno(payload, token) {''')
def pon(s, k, v):
    return re.sub(r'^%s=.*$' % k, lambda _: k + '=' + v, s, flags=re.M) if re.search(r'^%s=' % k, s, re.M) else s.rstrip('\n') + '\n%s=%s\n' % (k, v)
def escribe(p, s):
    st = os.stat(p)
    with open(p, 'w') as f: f.write(s)
    os.chown(p, st.st_uid, st.st_gid); os.chmod(p, st.st_mode & 0o777)
def arranca(serv, puerto):
    subprocess.run(['systemctl', 'restart', serv])
    for _ in range(15):
        time.sleep(1)
        try: return bool(json.load(urllib.request.urlopen('http://127.0.0.1:%d/health' % puerto, timeout=3)).get('ok'))
        except Exception: pass
    return False
def main():
    if os.geteuid() != 0: sys.exit('✖ Córrelo con sudo')
    ts = []
    while len(ts) < 3:
        t = getpass.getpass('Pega un token (no se ve) y da Enter%s: ' % (', o solo Enter si ya no hay más' if ts else ', o solo Enter para usar los guardados')).strip()
        if not t: break
        if not re.fullmatch(r'EAA\w{30,}', t): print('✖ Eso no parece un token de Meta; intenta de nuevo.'); continue
        ts.append(t)
    r = subprocess.run(['sudo', '-u', 'agente', NODE, '--no-warnings', '--env-file=.env', 'scripts/amg-token-dm.js'] + (['--todas'] if '--todas' in sys.argv else []), cwd=PANEL, input='\n'.join(ts), stdout=subprocess.PIPE, text=True); del ts
    res = re.search(r'^@@(.*)$', r.stdout, re.M)
    if r.returncode or not res: sys.exit('✖ No terminó; los agentes siguen como estaban.')
    print()
    for x in json.loads(res.group(1)):
        serv, env, js = agente(x['puerto']); nuevo = dos_apps(open(js).read()) if js else None
        if not env or not nuevo: print('✖ %s: no reconocí el código de su agente (puerto %d); no lo toqué. Avísale a Claude.' % (x['nombre'], x['puerto'])); continue
        viejo_env, viejo_js = open(env).read(), open(js).read()
        for p, c in ((env, env + '.antes-token'), (js, js + '.antes-dos-apps')):
            if p == js and viejo_js == nuevo: continue
            shutil.copy2(p, c); st = os.stat(p); os.chown(c, st.st_uid, st.st_gid)
            if p == env: os.chmod(c, 0o600)
        if viejo_js != nuevo:
            escribe(js, nuevo)
            if subprocess.run([NODE, '--check', js], capture_output=True).returncode: escribe(js, viejo_js); print('✖ %s: no lo toqué, el cambio no pasó la revisión' % x['nombre']); continue
        nuevo_env = pon(pon(viejo_env, 'META_PAGE_TOKEN', x['token']), 'META_IG_TOKEN', x['ig'])
        escribe(env, pon(nuevo_env, 'META_PAGE_TOKEN_2', x['respaldo']) if x.get('respaldo') else nuevo_env)
        if arranca(serv, x['puerto']): print('✔ %s: agente actualizado y encendido (arriba dice qué canal contesta)' % x['nombre'])
        else: escribe(env, viejo_env); escribe(js, viejo_js); print('✖ %s: no arrancó; regresé lo anterior (%s)' % (x['nombre'], 'funcionando' if arranca(serv, x['puerto']) else 'REVISAR'))
if __name__ == '__main__': main()
