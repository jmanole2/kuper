// La lista de leads enseña más de 300 y avisa cuando no caben todos; el diagnóstico de WhatsApp no imprime secretos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'll-')), SECRET_KEY: 'x', LOG_EVENTOS: '0', SCHEDULER: '0' });
const db = await import('../src/db.js'), { appLeadsPage } = await import('../src/web/views.js');
db.openDb();
const c = db.createClient({ slug: 'm', nombre: 'M', perfil: {}, config: {}, credentials: { agente_url: 'http://127.0.0.1:1', api_key: 'SECRETO-API', whatsapp: { token: 'SECRETO-TOKEN', phone_id: '1', waba_id: '2', numero: '+52 1' } } });
const ins = db.getDb().prepare("INSERT INTO leads (client_id, telefono, origen, estado) VALUES (?, ?, 'whatsapp', 'nuevo')");
const meter = (a, b) => { for (let i = a; i < b; i++) ins.run(c.id, `+52551000${String(i).padStart(4, '0')}`); };
const pagina = () => String(appLeadsPage(c, db.listLeads(c.id, { limit: 1000 }), {}, [], '', {}));

test('con 350 salen todos; con 1,100 avisa cuántos faltan', () => {
  meter(0, 350); assert.equal(db.contarLeads(c.id), 350); assert.ok(!pagina().includes('más recientes de'));
  meter(350, 1100); assert.match(pagina(), /Se muestran los 1,000 más recientes de 1,100/);
});
test('el diagnóstico encuentra al lead por sus últimos dígitos y no imprime secretos', async () => {
  const mock = path.join(process.env.DATA_DIR, 'f.mjs');
  fs.writeFileSync(mock, "globalThis.fetch=async(u)=>{u=String(u);const j=u.includes('/health')?{live:true,pausado:true}:u.includes('subscribed_apps')?{data:[]}:u.includes('/subscriptions')?{data:[{object:'whatsapp_business_account',fields:[{name:'history'}]}]}:{error:{message:'malo SECRETO-TOKEN'}};return new Response(JSON.stringify(j))}");
  const out = await new Promise((r) => { let t = ''; const p = spawn(process.execPath, ['--no-warnings', '--import', mock, path.resolve(import.meta.dirname, '../scripts/diag-whatsapp.js'), '--slug=m', '--tel=0007'], { env: process.env }); p.stdout.on('data', (d) => { t += d; }); p.stderr.on('data', (d) => { t += d; }); p.on('close', () => r(t)); });
  assert.match(out, /termina en 0007/); assert.match(out, /✖ Aviso "messages".*APAGADO/); assert.match(out, /✔ Aviso "history"/); assert.match(out, /NO está suscrita/); assert.ok(!/SECRETO/.test(out), out);
});
