import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let L;
before(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lealtad-'));
  process.env.STAFF_PIN ||= '1';
  process.env.SESSION_SECRET ||= 'test';
  L = await import('../src/loyalty.js');
});

test('alta valida nombre, teléfono y duplicados', () => {
  assert.throws(() => L.createCustomer({ name: 'A', phone: '5511111111' }), /nombre/);
  assert.throws(() => L.createCustomer({ name: 'Ana', phone: '123' }), /10 dígitos/);
  const c = L.createCustomer({ name: 'Ana', phone: '+52 55 1111 1111' });
  assert.equal(c.phone, '5511111111');
  assert.throws(() => L.createCustomer({ name: 'Otra', phone: '5511111111' }), /ya tiene/);
});

test('sellos, premios por umbral, reinicio y cooldown', () => {
  const c = L.createCustomer({ name: 'Beto', phone: '5522222222' });
  assert.equal(L.addStamp(c.serial).customer.stamps, 1);
  assert.throws(() => L.addStamp(c.serial), (e) => e.code === 'cooldown');
  let earned = [];
  for (let i = 2; i <= 10; i++) earned.push(...L.addStamp(c.serial, { force: true }).earned);
  assert.deepEqual(earned, ['Café americano gratis', 'Postre gratis', 'Desayuno gratis']);
  const s = L.summary(L.getBySerial(c.serial));
  assert.equal(s.stamps, 0);
  assert.equal(s.cardsDone, 1);
  assert.equal(s.available.length, 3);
  assert.equal(s.next.remaining, 4);
});

test('canje y deshacer', () => {
  const c = L.createCustomer({ name: 'Caro', phone: '5533333333' });
  for (let i = 1; i <= 4; i++) L.addStamp(c.serial, { force: true });
  assert.equal(L.summary(L.getBySerial(c.serial)).available.length, 1);
  // Deshacer el sello que dio el premio lo retira
  assert.equal(L.undoLastStamp(c.serial).customer.stamps, 3);
  assert.equal(L.summary(L.getBySerial(c.serial)).available.length, 0);
  L.addStamp(c.serial, { force: true });
  const r = L.summary(L.getBySerial(c.serial)).available[0];
  L.redeemReward(c.serial, r.id);
  assert.throws(() => L.redeemReward(c.serial, r.id), /ya se canjeó/);
  assert.throws(() => L.undoLastStamp(c.serial), /ya se canjeó/);
});

test('búsqueda por teléfono, serie y código corto', () => {
  const c = L.createCustomer({ name: 'Dani', phone: '5544444444' });
  assert.equal(L.find('55 4444 4444').id, c.id);
  assert.equal(L.find(c.serial).id, c.id);
  assert.equal(L.find(c.serial.slice(-6).toUpperCase()).id, c.id);
  assert.equal(L.find('zzz'), null);
});

test('un sello por día', async () => {
  const { config } = await import('../src/config.js');
  const prev = { ...config };
  Object.assign(config, { oneStampPerDay: true, stampCooldownMinutes: 0 });
  try {
    const c = L.createCustomer({ name: 'Eva', phone: '5555555555' });
    L.addStamp(c.serial);
    assert.throws(() => L.addStamp(c.serial), /sello de hoy/);
    assert.equal(L.addStamp(c.serial, { force: true }).customer.stamps, 2);
  } finally { Object.assign(config, prev); }
});
