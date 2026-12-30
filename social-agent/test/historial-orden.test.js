// Copiar el historial no debe empujar hacia abajo a quien acaba de escribir.
import test from 'node:test';
import assert from 'node:assert/strict';
Object.assign(process.env, { SECRET_KEY: 'x', LOG_EVENTOS: '0', SCHEDULER: '0' });
const db = await import('../src/db.js'), { importar, reordenar } = await import('../src/historialWa.js');
db.openDb(':memory:');
const c = db.createClient({ slug: 'm', nombre: 'M', perfil: {}, config: {}, credentials: {} }), viejo = (f, t) => [{ telefono: '+525511110001', rol: 'lead', texto: t, fecha: f }];
const primero = () => db.listLeads(c.id)[0].telefono;
test('un chat viejo que llega en dos partes conserva su fecha y el nuevo queda arriba', () => {
  importar(c, viejo('2026-08-01 10:00:00', 'a'));
  db.addLeadMessage(c.id, { telefono: '+525511110002' }, { rol: 'lead', texto: 'hola' });
  db.getDb().exec("UPDATE leads SET updated_at = datetime('now','-1 minute') WHERE telefono = '+525511110002'");
  importar(c, viejo('2026-07-01 10:00:00', 'b')); importar(c, viejo('2026-07-01 10:00:00', 'b'));
  assert.equal(primero(), '+525511110002');
  assert.equal(db.listLeads(c.id)[1].updated_at, '2026-08-01 10:00:00');
});
test('reordenar arregla lo que ya se había copiado', () => {
  db.getDb().exec("UPDATE leads SET updated_at = datetime('now','+1 minute') WHERE telefono = '+525511110001'");
  assert.equal(primero(), '+525511110001'); assert.ok(reordenar(c.id) >= 1); assert.equal(primero(), '+525511110002');
});
