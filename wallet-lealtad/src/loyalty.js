import crypto from 'node:crypto';
import { db } from './db.js';
import { config } from './config.js';

export class LoyaltyError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}

const now = () => Date.now();
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const randomHex = (bytes) => crypto.randomBytes(bytes).toString('hex');

/** Deja solo dígitos y conserva los últimos 10 (formato MX). */
export function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

const q = {
  bySerial: db.prepare('SELECT * FROM customers WHERE serial = ?'),
  byPhone: db.prepare('SELECT * FROM customers WHERE phone = ?'),
  byId: db.prepare('SELECT * FROM customers WHERE id = ?'),
  insert: db.prepare(`INSERT INTO customers (serial, auth_token, name, phone, created_at, updated_at, last_message)
                      VALUES (@serial, @auth_token, @name, @phone, @t, @t, @msg)`),
  update: db.prepare(`UPDATE customers SET stamps=@stamps, total_stamps=@total_stamps, cards_done=@cards_done,
                      last_stamp_at=@last_stamp_at, last_message=@last_message, updated_at=@updated_at WHERE id=@id`),
  available: db.prepare(`SELECT * FROM rewards WHERE customer_id = ? AND status = 'available' ORDER BY id`),
  rewardById: db.prepare('SELECT * FROM rewards WHERE id = ? AND customer_id = ?'),
  insertReward: db.prepare('INSERT INTO rewards (customer_id, name, stamps, earned_at) VALUES (?, ?, ?, ?)'),
  deleteReward: db.prepare(`DELETE FROM rewards WHERE id = ? AND status = 'available'`),
  redeemReward: db.prepare(`UPDATE rewards SET status = 'redeemed', redeemed_at = ? WHERE id = ?`),
  insertEvent: db.prepare('INSERT INTO events (customer_id, type, data, created_at) VALUES (?, ?, ?, ?)'),
  lastStampEvent: db.prepare(`SELECT * FROM events WHERE customer_id = ? AND type = 'stamp' AND undone = 0 ORDER BY id DESC LIMIT 1`),
  markUndone: db.prepare('UPDATE events SET undone = 1 WHERE id = ?'),
  history: db.prepare(`SELECT type, data, undone, created_at FROM events WHERE customer_id = ? ORDER BY id DESC LIMIT ?`),
};

export const getBySerial = (serial) => q.bySerial.get(String(serial || '')) || null;
export const getByPhone = (phone) => q.byPhone.get(normalizePhone(phone)) || null;
export const getById = (id) => q.byId.get(id) || null;

const bySuffix = db.prepare("SELECT * FROM customers WHERE serial LIKE '%' || ? LIMIT 2");
/** Busca por QR (serie completa), teléfono de 10 dígitos o el código corto de 6 caracteres impreso bajo el QR. */
export function find(query) {
  const v = String(query || '').trim();
  if (/^[0-9a-f]{24}$/i.test(v)) return getBySerial(v.toLowerCase());
  if (normalizePhone(v).length === 10) return getByPhone(v);
  if (/^[0-9a-f]{6}$/i.test(v)) {
    const rows = bySuffix.all(v.toLowerCase());
    return rows.length === 1 ? rows[0] : null;
  }
  return null;
}

// Cada cambio cae en un segundo distinto: Apple compara Last-Modified con precisión de segundos.
function save(c) {
  c.updated_at = Math.max(now(), Math.floor(c.updated_at / 1000) * 1000 + 1000);
  q.update.run(c);
  return c;
}

export function createCustomer({ name, phone }) {
  name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  phone = normalizePhone(phone);
  if (name.length < 2) throw new LoyaltyError('name', 'Escribe tu nombre.');
  if (phone.length !== 10) throw new LoyaltyError('phone', 'Escribe un teléfono de 10 dígitos.');
  if (getByPhone(phone)) throw new LoyaltyError('exists', 'Este teléfono ya tiene una tarjeta. Búscala en tu Wallet o pide ayuda en caja.', 409);
  const t = now();
  const serial = randomHex(12);
  q.insert.run({ serial, auth_token: randomHex(24), name, phone, t, msg: `¡Bienvenido, ${name.split(' ')[0]}! Junta sellos en cada visita.` });
  return getBySerial(serial);
}

/** Estado listo para pintar en la tarjeta. */
export function summary(c) {
  const per = config.stampsPerCard;
  const next = config.rewards.find((r) => r.stamps > c.stamps) || config.rewards[0];
  const remaining = next.stamps > c.stamps ? next.stamps - c.stamps : per - c.stamps + next.stamps;
  const available = q.available.all(c.id);
  return {
    name: c.name,
    stamps: c.stamps,
    perCard: per,
    next: { name: next.name, remaining },
    available: available.map((r) => ({ id: r.id, name: r.name })),
    totalStamps: c.total_stamps,
    cardsDone: c.cards_done,
    message: c.last_message,
    lastStampAt: c.last_stamp_at,
  };
}

export const addStamp = db.transaction((serial, { force = false } = {}) => {
  const c = getBySerial(serial);
  if (!c) throw new LoyaltyError('not_found', 'Tarjeta no encontrada.', 404);
  if (!force && c.last_stamp_at) {
    if (config.oneStampPerDay && sameDay(c.last_stamp_at, now())) {
      throw new LoyaltyError('cooldown', 'Este cliente ya recibió su sello de hoy (es un sello por día).', 429);
    }
    const cooldown = (config.stampCooldownMinutes || 0) * 60_000;
    if (now() - c.last_stamp_at < cooldown) {
      const mins = Math.ceil((cooldown - (now() - c.last_stamp_at)) / 60_000);
      throw new LoyaltyError('cooldown', `Este cliente ya recibió un sello hace poco (faltan ${mins} min).`, 429);
    }
  }
  const before = { stamps: c.stamps, cards_done: c.cards_done, last_stamp_at: c.last_stamp_at, last_message: c.last_message };
  c.stamps += 1;
  c.total_stamps += 1;
  c.last_stamp_at = now();

  const earned = config.rewards.filter((r) => r.stamps === c.stamps);
  const rewardIds = earned.map((r) => Number(q.insertReward.run(c.id, r.name, r.stamps, now()).lastInsertRowid));

  const completed = c.stamps >= config.stampsPerCard;
  if (completed) { c.stamps = 0; c.cards_done += 1; }

  c.last_message = earned.length
    ? `¡Ganaste ${earned.map((r) => r.name).join(' y ')}! Muéstralo en caja para canjearlo.`
    : `Sumaste un sello: llevas ${c.stamps} de ${config.stampsPerCard}.`;
  if (completed && !earned.length) c.last_message = '¡Completaste tu tarjeta! Empiezas una nueva.';

  save(c);
  q.insertEvent.run(c.id, 'stamp', JSON.stringify({ before, rewardIds }), now());
  return { customer: c, earned: earned.map((r) => r.name) };
});

export const undoLastStamp = db.transaction((serial) => {
  const c = getBySerial(serial);
  if (!c) throw new LoyaltyError('not_found', 'Tarjeta no encontrada.', 404);
  const ev = q.lastStampEvent.get(c.id);
  if (!ev) throw new LoyaltyError('no_stamp', 'No hay sellos para deshacer.');
  if (now() - ev.created_at > config.undoWindowMinutes * 60_000) {
    throw new LoyaltyError('too_old', `Solo se puede deshacer un sello en los primeros ${config.undoWindowMinutes} minutos.`);
  }
  const { before, rewardIds } = JSON.parse(ev.data);
  for (const id of rewardIds) {
    const r = q.rewardById.get(id, c.id);
    if (r && r.status === 'redeemed') throw new LoyaltyError('redeemed', `No se puede deshacer: el premio "${r.name}" ya se canjeó.`);
  }
  rewardIds.forEach((id) => q.deleteReward.run(id));
  Object.assign(c, before);
  c.total_stamps = Math.max(0, c.total_stamps - 1);
  c.last_message = `Se corrigió tu tarjeta: llevas ${c.stamps} de ${config.stampsPerCard} sellos.`;
  save(c);
  q.markUndone.run(ev.id);
  q.insertEvent.run(c.id, 'undo', JSON.stringify({ eventId: ev.id }), now());
  return { customer: c };
});

export const redeemReward = db.transaction((serial, rewardId) => {
  const c = getBySerial(serial);
  if (!c) throw new LoyaltyError('not_found', 'Tarjeta no encontrada.', 404);
  const r = q.rewardById.get(Number(rewardId), c.id);
  if (!r) throw new LoyaltyError('no_reward', 'Premio no encontrado.', 404);
  if (r.status !== 'available') throw new LoyaltyError('redeemed', 'Este premio ya se canjeó.', 409);
  q.redeemReward.run(now(), r.id);
  c.last_message = `Canjeaste ${r.name}. ¡Gracias por tu visita!`;
  save(c);
  q.insertEvent.run(c.id, 'redeem', JSON.stringify({ rewardId: r.id, name: r.name }), now());
  return { customer: c, reward: r.name };
});

export const history = (c, limit = 10) =>
  q.history.all(c.id, limit).map((e) => ({ ...e, data: JSON.parse(e.data) }));

export function stats() {
  const since = new Date(); since.setHours(0, 0, 0, 0);
  const t = since.getTime();
  const one = (sql, ...a) => db.prepare(sql).pluck().get(...a);
  return {
    customers: one('SELECT COUNT(*) FROM customers'),
    newToday: one('SELECT COUNT(*) FROM customers WHERE created_at >= ?', t),
    stampsToday: one(`SELECT COUNT(*) FROM events WHERE type='stamp' AND undone=0 AND created_at >= ?`, t),
    redeemedToday: one(`SELECT COUNT(*) FROM events WHERE type='redeem' AND created_at >= ?`, t),
    rewardsPending: one(`SELECT COUNT(*) FROM rewards WHERE status='available'`),
  };
}
