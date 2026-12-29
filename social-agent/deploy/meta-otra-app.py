#!/usr/bin/env python3
# Conecta al panel otra app de Meta (p. ej. la de un cliente, dentro de su propio portafolio): pide el ID y la clave secreta oculta, la
# prueba, la guarda en META_OTRAS_APPS_SECRETS y hace que la app mande aquí los mensajes de Messenger. Nunca imprime claves.
# No toca las apps que ya están. Copia: .env.antes-otra-app. Se puede correr dos veces.
#   sudo python3 /opt/agente-social/social-agent/deploy/meta-otra-app.py
import getpass, json, os, re, shutil, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
PANEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV = os.environ.get('ENV_PANEL') or os.path.join(PANEL, '.env'); GRAPH = os.environ.get('GRAPH_URL') or 'https://graph.facebook.com/v23.0'
CAMPOS = ['messages', 'messaging_postbacks', 'messaging_referrals']
def graph(metodo, ruta, **p):
    q = urllib.parse.urlencode(p); url = '%s/%s' % (GRAPH, ruta)
    r = urllib.request.Request(url if metodo == 'POST' else url + '?' + q, data=q.encode() if metodo == 'POST' else None, method=metodo)
    try: return json.load(urllib.request.urlopen(r, timeout=30))
    except urllib.error.HTTPError as e:
        try: m = json.load(e)['error']['message']
        except Exception: m = 'HTTP %d' % e.code
        raise RuntimeError(re.sub(r'\d+\|\w+|EAA\w+', '…', m)[:200])
    except urllib.error.URLError as e: raise RuntimeError('sin conexión con Meta (%s)' % e.reason)
def valor(s, k):
    m = re.search(r'^%s=(.*)$' % k, s, re.M); return m.group(1).strip().strip('"\'') if m else ''
def reinicia():
    if os.environ.get('SIN_REINICIO'): return True
    subprocess.run(['systemctl', 'restart', 'agente-social']); time.sleep(5)
    return subprocess.run(['systemctl', 'is-active', '--quiet', 'agente-social']).returncode == 0
def main():
    if os.geteuid() != 0: sys.exit('✖ Córrelo con sudo')
    s = open(ENV, encoding='utf-8').read(); verifica = valor(s, 'META_WEBHOOK_VERIFY_TOKEN'); base = valor(s, 'PUBLIC_BASE_URL').rstrip('/')
    if not verifica or not base.startswith('https://'): sys.exit('✖ Al panel le falta META_WEBHOOK_VERIFY_TOKEN o PUBLIC_BASE_URL. No cambié nada.')
    aid = input('ID de la app (solo números): ').strip()
    if not re.fullmatch(r'\d{8,20}', aid): sys.exit('✖ Ese no es un ID de app. No cambié nada.')
    sec = getpass.getpass('Clave secreta de la app (no se ve) y da Enter: ').strip()
    if not re.fullmatch(r'[0-9a-f]{32}', sec): sys.exit('✖ Eso no parece la clave secreta (32 letras y números). No cambié nada.')
    tk = '%s|%s' % (aid, sec)
    try: nombre = graph('GET', aid, fields='name', access_token=tk)['name']
    except (RuntimeError, KeyError) as e: sys.exit('✖ Meta no aceptó ese ID con esa clave: %s. No cambié nada.' % e)
    print('✔ App "%s"' % nombre)
    otras = [x.strip() for x in valor(s, 'META_OTRAS_APPS_SECRETS').split(',') if x.strip()]
    if sec in otras or sec == valor(s, 'META_APP_SECRET'): print('· Su clave ya estaba en el panel')
    else:
        linea = 'META_OTRAS_APPS_SECRETS=' + ','.join(otras + [sec])
        n = re.sub(r'^META_OTRAS_APPS_SECRETS=.*$', lambda _: linea, s, flags=re.M) if re.search(r'^META_OTRAS_APPS_SECRETS=', s, re.M) else s.rstrip('\n') + '\n' + linea + '\n'
        shutil.copy2(ENV, ENV + '.antes-otra-app'); d = os.stat(ENV); os.chown(ENV + '.antes-otra-app', d.st_uid, d.st_gid)
        with open(ENV, 'r+', encoding='utf-8') as f: f.write(n); f.truncate()  # mismo archivo: conserva dueño y permisos
        if not reinicia():
            with open(ENV, 'r+', encoding='utf-8') as f: f.write(s); f.truncate()
            sys.exit('✖ El panel no arrancó; regresé lo anterior (%s).' % ('funcionando' if reinicia() else 'REVISAR'))
        print('✔ Clave guardada en el panel')
    aqui = base + '/webhooks/meta'
    try:
        p = next((x for x in graph('GET', aid + '/subscriptions', access_token=tk).get('data', []) if x.get('object') == 'page'), None)
        campos = [f.get('name') if isinstance(f, dict) else f for f in (p or {}).get('fields', [])]
        if p and p.get('callback_url') != aqui: sys.exit('✖ Esa app ya manda sus mensajes a otra dirección (%s). No la cambié; avísale a Claude.' % p.get('callback_url'))
        if p and p.get('active') is not False and 'messages' in campos: print('✔ Ya mandaba los mensajes de Messenger al panel')
        else:
            graph('POST', aid + '/subscriptions', object='page', callback_url=aqui, verify_token=verifica, fields=','.join(dict.fromkeys(campos + CAMPOS)), access_token=tk)
            print('✔ Ahora manda los mensajes de Messenger al panel')
    except RuntimeError as e: sys.exit('✖ No pude conectar sus mensajes: %s' % e)
    print('\nListo. Sigue el token de esa app: sudo python3 %s/deploy/amg-token.py' % PANEL)
if __name__ == '__main__': main()
