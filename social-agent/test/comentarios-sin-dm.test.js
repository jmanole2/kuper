import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'com-')); process.env.SECRET_KEY = 'x'.repeat(32); process.env.DRY_RUN = '0';
const db = await import('../src/db.js'); const com = await import('../src/engage/comentarios.js');
test('si el mensaje privado falla, la respuesta pública sale (salvo que prometa ese mensaje)', async () => {
  db.openDb(); com.ensureTables();
  const c = db.createClient({ slug: 'm', nombre: 'M', perfil: { cliente: 'M', pilares_de_contenido: [] }, config: {}, credentials: { meta: { page_id: '1', page_token: 't' } } });
  const cl = db.getClient(c.id ?? c); const posts = [];
  com.hooks.graph = async (m, p, b) => { if (/messages$/.test(p)) throw new Error('sin permiso'); posts.push([p, b.message]); return {}; };
  const fila = (id) => ({ comment_id: id, canal: 'facebook', texto: 'hola', comentado_at: new Date().toISOString() });
  assert.equal(await com.enviar(cl, fila('a'), { publica: 'Abrimos a la 1 pm', dm: 'Hola' }), 'enviado');
  assert.equal(await com.enviar(cl, fila('b'), { publica: 'Te mandamos mensaje', dm: 'Hola' }), 'error');
  assert.deepEqual(posts, [['a/comments', 'Abrimos a la 1 pm']]);
});
