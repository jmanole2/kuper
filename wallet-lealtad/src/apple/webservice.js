// Web service de PassKit: https://developer.apple.com/documentation/walletpasses/adding-a-web-service-to-update-passes
import express from 'express';
import { env } from '../config.js';
import { db } from '../db.js';
import { getBySerial } from '../loyalty.js';
import { buildApplePass } from './pass.js';

const q = {
  find: db.prepare('SELECT 1 FROM apple_registrations WHERE device_id = ? AND serial = ?'),
  upsert: db.prepare(`INSERT INTO apple_registrations (device_id, serial, push_token, created_at) VALUES (?, ?, ?, ?)
                      ON CONFLICT(device_id, serial) DO UPDATE SET push_token = excluded.push_token`),
  remove: db.prepare('DELETE FROM apple_registrations WHERE device_id = ? AND serial = ?'),
  serials: db.prepare(`SELECT c.serial, c.updated_at FROM apple_registrations r JOIN customers c ON c.serial = r.serial
                       WHERE r.device_id = ? AND c.updated_at > ?`),
};

export const router = express.Router();

/** Valida "Authorization: ApplePass <token>" contra la tarjeta. */
function authorized(req) {
  const c = getBySerial(req.params.serial);
  const header = req.get('authorization') || '';
  if (!c || req.params.passTypeId !== env.apple.passTypeId || header !== `ApplePass ${c.auth_token}`) return null;
  return c;
}

router.post('/v1/devices/:deviceId/registrations/:passTypeId/:serial', express.json(), (req, res) => {
  const c = authorized(req);
  if (!c) return res.sendStatus(401);
  const token = req.body?.pushToken;
  if (!token) return res.sendStatus(400);
  const existed = q.find.get(req.params.deviceId, c.serial);
  q.upsert.run(req.params.deviceId, c.serial, token, Date.now());
  res.sendStatus(existed ? 200 : 201);
});

router.delete('/v1/devices/:deviceId/registrations/:passTypeId/:serial', (req, res) => {
  const c = authorized(req);
  if (!c) return res.sendStatus(401);
  q.remove.run(req.params.deviceId, c.serial);
  res.sendStatus(200);
});

router.get('/v1/devices/:deviceId/registrations/:passTypeId', (req, res) => {
  if (req.params.passTypeId !== env.apple.passTypeId) return res.sendStatus(404);
  const since = Number(req.query.passesUpdatedSince) || 0;
  const rows = q.serials.all(req.params.deviceId, since);
  if (!rows.length) return res.sendStatus(204);
  res.json({
    serialNumbers: rows.map((r) => r.serial),
    lastUpdated: String(Math.max(...rows.map((r) => r.updated_at))),
  });
});

router.get('/v1/passes/:passTypeId/:serial', async (req, res, next) => {
  try {
    const c = authorized(req);
    if (!c) return res.sendStatus(401);
    const modified = Math.floor(c.updated_at / 1000) * 1000;
    const since = Date.parse(req.get('if-modified-since') || '');
    if (!Number.isNaN(since) && modified <= since) return res.sendStatus(304);
    res.set({ 'Content-Type': 'application/vnd.apple.pkpass', 'Last-Modified': new Date(modified).toUTCString() });
    res.send(await buildApplePass(c));
  } catch (e) { next(e); }
});

router.post('/v1/log', express.json(), (req, res) => {
  for (const line of req.body?.logs || []) console.warn('[wallet log]', line);
  res.sendStatus(200);
});
