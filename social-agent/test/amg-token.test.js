// Tokens de AMG: Fat Bastard conserva la app de Kuper (revisión de Meta) y la app propia de AMG queda de respaldo;
// el agente contesta con el respaldo solo si Meta rechaza a la principal por permiso.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'amgt-'));
Object.assign(process.env, { DATA_DIR: dir, SECRET_KEY: 'x', LOG_EVENTOS: '0', SCHEDULER: '0' });
const { execFileSync } = await import('node:child_process'), { pathToFileURL } = await import('node:url');
const db = await import('../src/db.js'); db.openDb();
const alta = (slug, nombre, page, puerto, tok = `VIEJO${page}`) => db.createClient({ slug, nombre, perfil: {}, config: {}, credentials: { agente_url: `http://127.0.0.1:${puerto}`, meta: { ...(page ? { page_id: page } : {}), page_token: tok } } });
const fb = alta('amg-fatbastard', 'Fat Bastard', '11', 4001), pal = alta('amg-palermo', 'Palermo', '22', 4002), gal = alta('amg-muygallito', 'Muy Gallito', null, 4003, 'MUERTO');
db.createClient({ slug: 'kuper-media', nombre: 'K', perfil: {}, config: {}, credentials: { meta: { ads_token: 'KUPER' } } });
const mock = path.join(dir, 'f.mjs');
fs.writeFileSync(mock, `globalThis.fetch=async(u,o={})=>{const x=new URL(String(u)),p=x.pathname.replace(/^\\/v[\\d.]+\\//,''),J=(j,s=200)=>new Response(JSON.stringify(j),{status:s}),E=(m)=>J({error:{message:m,code:10}},400);
const tk=x.searchParams.get('input_token')||x.searchParams.get('access_token')||(o.body?new URLSearchParams(String(o.body)).get('access_token'):'')||'',k=/^(VIEJO|KUPER|EAAPERSONA|LARGO)/.test(tk);
if(p==='oauth/access_token')return J(x.searchParams.get('client_secret')==='s'&&x.searchParams.get('fb_exchange_token')==='EAAPERSONA'?{access_token:'LARGO'}:{});
if(p==='debug_token')return tk==='MUERTO'?E('expired'):J({data:{is_valid:true,app_id:k?'1':'2',application:k?'Kuper':'AMG Atención',expires_at:tk==='EAAPERSONA'?1900000000:0,scopes:k?['pages_messaging','instagram_manage_messages']:['pages_messaging']}});
if(p==='me/accounts')return tk==='EAAPERSONA'?E('corto'):J({data:tk==='LARGO'?[{id:'22',name:'Palermo',access_token:'LARGO22',instagram_business_account:{id:'922'}},{id:'33',name:'Muy Gallito MX',access_token:'LARGO33',instagram_business_account:{id:'933'}}]:process.env.SIN_COMPARTIR&&k?[]:k?[{id:'33',name:'Muy Gallito MX',access_token:'KUPER33',instagram_business_account:{id:'933'}}]:[{id:'11',name:'Fat Bastard',access_token:'NUEVO11'},{id:'22',name:'Palermo',access_token:'NUEVO22'},{id:'33',name:'Muy Gallito MX',access_token:'NUEVO33'}]});
if(p==='1/permissions')return J({data:[{permission:'instagram_manage_messages',status:'live'}]});if(/permissions$/.test(p))return J({data:[]});
if(/subscriptions$/.test(p))return J({data:['page','instagram'].map((object)=>({object,active:true,fields:[{name:'messages'}]}))});
if(/conversations$/.test(p))return J({data:[{updated_time:new Date().toISOString(),participants:{data:[{id:'9'}]}}]});
if(/\\/messages$/.test(p)&&(k||process.env.SIN_PUBLICAR))return E('(#10) not admins until pages_messaging permission is reviewed');
return J({success:true})}`);
const corre = (a = [], env = {}, input = 'EAANUEVO\n') => { const r = spawnSync(process.execPath, ['--no-warnings', '--import', mock, path.resolve(import.meta.dirname, '../scripts/amg-token-dm.js'), ...a], { input, encoding: 'utf8', env: { ...process.env, META_APP_SECRET: 's', ...env } });
  return { txt: r.stderr, out: Object.fromEntries((JSON.parse(r.stdout.match(/^@@(.*)$/m)?.[1] || '[]')).map((x) => [x.nombre, x])) }; };

test('app sin publicar: nadie pierde su token y el respaldo queda puesto', () => {
  const r = corre([], { SIN_PUBLICAR: '1' });
  assert.deepEqual([r.out['Fat Bastard'].token, r.out['Fat Bastard'].respaldo], ['VIEJO11', 'NUEVO11'], r.txt);
  assert.deepEqual([r.out.Palermo.token, r.out.Palermo.respaldo], ['VIEJO22', 'NUEVO22']);
  assert.match(r.txt, /no está publicada/); assert.ok(!/NUEVO\d|VIEJO\d|KUPER\d/.test(r.txt));
});
test('publicada: Fat Bastard sigue con Kuper y respaldo; Palermo y Muy Gallito contestan con AMG', () => {
  const r = corre([], {}, '\n');
  assert.deepEqual([r.out['Fat Bastard'].token, r.out['Fat Bastard'].respaldo], ['VIEJO11', 'NUEVO11'], r.txt);
  assert.equal(corre().out.Palermo.token, 'NUEVO22');
  const q = corre(), g = q.out['Muy Gallito']; assert.deepEqual([g.token, g.ig], ['NUEVO33', 'KUPER33'], q.txt);
});
test('token de una persona: rescata Muy Gallito sin quitarle su token a las demás', () => {
  const c = db.getClient(gal.id); db.updateClient(gal.id, { credentials: { ...db.clientCredentials(c), meta: { page_id: '33', page_token: 'MUERTO' } } });
  const r = corre([], { SIN_COMPARTIR: '1', META_APP_ID: '1' }, 'EAAPERSONA\n');
  assert.equal(r.out['Muy Gallito']?.ig, 'LARGO33', r.txt); assert.match(r.txt, /Instagram: listo con "Kuper"/); assert.equal(r.out['Muy Gallito'].respaldo, '');
  assert.ok(!String(r.out.Palermo?.token).startsWith('LARGO') && !String(r.out.Palermo?.ig).startsWith('LARGO'), 'Palermo conserva el suyo'); assert.ok(!/PERSONA|LARGO/.test(r.txt));
  assert.match(corre([], { META_APP_ID: '9' }, 'EAAPERSONA\n').txt, /vence el/);
});
test('el agente usa el respaldo solo cuando Meta rechaza por permiso', async () => {
  const base = `import { cfg } from './config.js';\nasync function realTransport(payload) {\n  const res = await fetch('x', { headers: { Authorization: \`Bearer \${cfg.meta.pageToken}\` }, body: JSON.stringify(payload) });\n  const body = await res.json().catch(() => ({}));\n  if (!res.ok) throw new Error(\`Meta \${res.status}: \${JSON.stringify(body?.error || body).slice(0, 300)}\`);\n  return body;\n}\nexport const manda = (p) => realTransport(p);\nexport function parse(ms, platform) { for (const m of ms) { if (!m.sender?.id) continue; } }\n`;
  const py = path.resolve(import.meta.dirname, '../deploy/amg-token.py');
  const parche = (t) => execFileSync('python3', ['-c', "import sys,importlib.util as u;sys.dont_write_bytecode=True;s=u.spec_from_file_location('a',sys.argv[1]);m=u.module_from_spec(s);s.loader.exec_module(m);sys.stdout.write(m.dos_apps(sys.stdin.read()))", py], { input: t, encoding: 'utf8' });
  const js = parche(base); assert.equal(parche(js), js, 'se puede correr otra vez');
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}'); fs.writeFileSync(path.join(dir, 'config.js'), "export const cfg = { meta: { pageToken: 'P' } };"); fs.writeFileSync(path.join(dir, 'meta.js'), js);
  Object.assign(process.env, { META_IG_TOKEN: 'I', META_PAGE_TOKEN_2: 'R' });
  const M = await import(pathToFileURL(path.join(dir, 'meta.js'))), antes = globalThis.fetch; let uso = [], falla = {};
  globalThis.fetch = async (_u, o) => { const t = o.headers.Authorization.slice(7); uso.push(t); return falla[t] ? new Response(JSON.stringify({ error: { message: 'x', code: falla[t] } }), { status: 400 }) : new Response('{}'); };
  try {
    M.parse([{ sender: { id: 'f' } }], 'fb'); M.parse([{ sender: { id: 'g' } }], 'ig');
    await M.manda({ recipient: { id: 'f' } }); assert.deepEqual(uso, ['P']);
    uso = []; falla = { P: 10 }; await M.manda({ recipient: { id: 'f' } }); assert.deepEqual(uso, ['P', 'R']);
    uso = []; falla = { P: 100 }; await assert.rejects(M.manda({ recipient: { id: 'f' } })); assert.deepEqual(uso, ['P']);
    uso = []; falla = { P: 10, R: 10 }; await assert.rejects(M.manda({ recipient: { id: 'f' } }), /^Error: Meta 400.*respaldo/);
    uso = []; falla = {}; await M.manda({ recipient: { id: 'g' } }); assert.deepEqual(uso, ['I']);
  } finally { globalThis.fetch = antes; }
});
