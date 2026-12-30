// El cambio de token de AMG no mueve a Fat Bastard mientras Meta revisa la app de Kuper; con --todas sí.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'amgt-'));
Object.assign(process.env, { DATA_DIR: dir, SECRET_KEY: 'x', LOG_EVENTOS: '0', SCHEDULER: '0' });
const db = await import('../src/db.js'); db.openDb();
const alta = (slug, nombre, page, puerto) => db.createClient({ slug, nombre, perfil: {}, config: {}, credentials: { agente_url: `http://127.0.0.1:${puerto}`, meta: { page_id: page, page_token: `VIEJO${page}` } } });
const fb = alta('amg-fatbastard', 'Fat Bastard', '11', 4001), pal = alta('amg-palermo', 'Palermo', '22', 4002);
const mock = path.join(dir, 'f.mjs');
fs.writeFileSync(mock, `globalThis.fetch=async(u)=>{const x=new URL(String(u)),p=x.pathname.replace(/^\\/v[\\d.]+\\//,''),J=(j,s=200)=>new Response(JSON.stringify(j),{status:s}),tk=x.searchParams.get('input_token')||'';
if(p==='debug_token')return J({data:{is_valid:true,app_id:tk.startsWith('VIEJO')?'1':'2',application:tk.startsWith('VIEJO')?'Kuper':'AMG Atención',expires_at:0,scopes:tk.startsWith('VIEJO')?[]:['pages_messaging']}});
if(p==='me/accounts')return J({data:[{id:'11',name:'Fat Bastard',access_token:'NUEVO11'},{id:'22',name:'Palermo',access_token:'NUEVO22'}]});
if(/permissions$/.test(p))return J({data:[]});
if(/subscriptions$/.test(p))return J({data:[{object:'page',active:true,fields:[{name:'messages'}]}]});
if(/conversations$/.test(p))return J({data:[{updated_time:new Date().toISOString(),participants:{data:[{id:'9'}]}}]});
return J({success:true})}`);
const corre = (...a) => { const r = spawnSync(process.execPath, ['--no-warnings', '--import', mock, path.resolve(import.meta.dirname, '../scripts/amg-token-dm.js'), ...a], { input: 'EAANUEVO\n', encoding: 'utf8', env: { ...process.env, META_APPS: '' } });
  return { txt: r.stderr, out: JSON.parse(r.stdout.match(/^@@(.*)$/m)?.[1] || 'null') }; };
const dm = (c) => db.clientCredentials(db.getClient(c.id)).meta.page_token_dm;

test('Palermo cambia y Fat Bastard se queda', () => {
  const r = corre(); assert.deepEqual(r.out?.map((x) => x.nombre), ['Palermo'], r.txt);
  assert.match(r.txt, /Fat Bastard: no la toqué/); assert.equal(dm(pal), 'NUEVO22'); assert.equal(dm(fb), undefined); assert.ok(!/NUEVO\d|VIEJO/.test(r.txt));
});
test('con --todas también cambia Fat Bastard', () => { corre('--todas'); assert.equal(dm(fb), 'NUEVO11'); });
