#!/usr/bin/env python3
# Token nuevo de mensajes directos (Messenger + Instagram) para las marcas de AMG: lo pide oculto, lo prueba y lo pone en el panel y en
# el agente de cada marca que lo necesita (scripts/amg-token-dm.js). Nunca imprime tokens. Deja copia del .env en .env.antes-token.
#   sudo python3 /opt/agente-social/social-agent/deploy/amg-token.py
import getpass, json, os, re, shutil, subprocess, sys, time, urllib.request
PANEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); NODE = '/opt/agente-social/node/bin/node'
def corre(*a): return subprocess.run(a, capture_output=True, text=True).stdout
def agente(puerto):
    """(servicio, archivo .env) del agente que escucha en ese puerto."""
    m = re.search(r'pid=(\d+)', corre('ss', '-ltnpH', 'sport = :%d' % puerto))
    if not m: return None, None
    pid = m.group(1); u = re.search(r'/([^/\n]+\.service)', open('/proc/%s/cgroup' % pid).read())
    if not u: return None, None
    envs = re.findall(r'(/\S+?)(?: \(|$)', corre('systemctl', 'show', u.group(1), '-p', 'EnvironmentFiles', '--value'), re.M) + [os.path.join(os.readlink('/proc/%s/cwd' % pid), '.env')]
    return u.group(1), next((e for e in envs if os.path.isfile(e) and re.search(r'^META_PAGE_TOKEN=', open(e).read(), re.M)), None)
def main():
    if os.geteuid() != 0: sys.exit('✖ Córrelo con sudo')
    t = getpass.getpass('Pega el token (no se ve) y da Enter: ').strip()
    r = subprocess.run(['sudo', '-u', 'agente', NODE, '--no-warnings', '--env-file=.env', 'scripts/amg-token-dm.js'], cwd=PANEL, input=t, stdout=subprocess.PIPE, text=True); del t
    if r.returncode: sys.exit(1)
    for x in json.loads(r.stdout.strip().splitlines()[-1]):
        serv, env = agente(x['puerto'])
        if not env: print('✖ %s: quedó en el panel, pero no encontré la configuración de su agente (puerto %d)' % (x['nombre'], x['puerto'])); continue
        st = os.stat(env); s = open(env).read(); copia = env + '.antes-token'
        shutil.copy2(env, copia); os.chown(copia, st.st_uid, st.st_gid); os.chmod(copia, 0o600)
        with open(env, 'w') as f: f.write(re.sub(r'^META_PAGE_TOKEN=.*$', lambda _: 'META_PAGE_TOKEN=' + x['token'], s, flags=re.M))
        subprocess.run(['systemctl', 'restart', serv]); ok = False
        for _ in range(15):
            time.sleep(1)
            try: ok = json.load(urllib.request.urlopen('http://127.0.0.1:%d/health' % x['puerto'], timeout=3)).get('ok'); break
            except Exception: pass
        if ok: print('✔ %s: su agente ya usa el token nuevo' % x['nombre'])
        else:
            shutil.copy2(copia, env); os.chown(env, st.st_uid, st.st_gid); os.chmod(env, st.st_mode & 0o777); subprocess.run(['systemctl', 'restart', serv]); print('✖ %s: su agente no arrancó con el token nuevo; regresé el anterior' % x['nombre'])
if __name__ == '__main__': main()
