// La conversación en celular: no se va de lado y se puede pasar a la anterior o la siguiente.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'chc-')), SECRET_KEY: 'x', LOG_EVENTOS: '0', SCHEDULER: '0' });
const db = await import('../src/db.js'), { appLeadsPage, appChatPage } = await import('../src/web/views.js'), { FICHA_CSS } = await import('../src/web/embudo.js');
db.openDb(':memory:');
const c = db.createClient({ slug: 'm', nombre: 'M', perfil: {}, config: {}, credentials: {} });
const l = db.addLeadMessage(c.id, { telefono: '5511110001', nombre: 'Ana' }, { rol: 'lead', texto: 'hola' });

test('la columna del chat se encoge al ancho del celular', () => assert.match(FICHA_CSS, /max-width:980px\)\{\.chat-wrap\{grid-template-columns:minmax\(0,1fr\)\}/));
test('la lista trae los botones y los scripts de la página son válidos', () => {
  const lista = String(appLeadsPage(c, db.listLeads(c.id), {}, [], '', {}));
  assert.match(lista, /‹ Anterior/); assert.match(lista, /Siguiente ›/); assert.match(lista, /kuper-chat-siguiente/);
  const chat = String(appChatPage(c, l, db.leadMessages(l.id), { base: `/app/leads/${l.id}`, puedeResponder: true }));
  assert.match(chat, /k-borrador:/);
  for (const h of [lista, chat]) for (const [, js] of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(js));
});
