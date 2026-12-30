import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('la página "Sin conexión" solo atiende al abrir páginas, no al mandar un formulario', () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, '../src/server.js'), 'utf8');
  const linea = src.split('\n').find((l) => l.startsWith("self.addEventListener('fetch'"));
  let manejar; new Function('self', 'fetch', 'SIN_RED', 'Response', linea)({ addEventListener: (_n, f) => { manejar = f; } }, async () => { throw new Error('red'); }, 'Sin conexión', Response);
  const atiende = (request) => { let si = false; manejar({ request, respondWith: (p) => { si = true; p.catch?.(() => {}); } }); return si; };
  assert.equal(atiende({ mode: 'navigate', method: 'GET' }), true);
  assert.equal(atiende({ mode: 'navigate', method: 'POST' }), false);
  assert.equal(atiende({ mode: 'cors', method: 'GET' }), false);
});
