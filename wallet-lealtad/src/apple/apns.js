import fs from 'node:fs';
import http2 from 'node:http2';
import { env } from '../config.js';
import { db } from '../db.js';

const a = env.apple;
let session;

function connect() {
  if (session && !session.closed && !session.destroyed) return session;
  session = http2.connect(a.apnsHost, {
    cert: fs.readFileSync(a.certPath),
    key: fs.readFileSync(a.keyPath),
    passphrase: a.keyPassphrase,
  });
  session.on('error', (e) => console.error('[apns] sesión:', e.message));
  session.on('goaway', () => session.close());
  session.unref();
  return session;
}

function send(token) {
  return new Promise((resolve) => {
    const req = connect().request({
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      'apns-topic': a.passTypeId,
      'content-type': 'application/json',
    });
    let status = 0;
    let body = '';
    req.setTimeout(10_000, () => { req.close(); resolve({ status: 0, body: 'timeout' }); });
    req.on('response', (h) => { status = h[':status']; });
    req.on('data', (d) => { body += d; });
    req.on('end', () => resolve({ status, body }));
    req.on('error', (e) => resolve({ status: 0, body: e.message }));
    req.end('{}');
  });
}

const tokensFor = db.prepare('SELECT DISTINCT push_token FROM apple_registrations WHERE serial = ?').pluck();
const dropToken = db.prepare('DELETE FROM apple_registrations WHERE push_token = ?');

/** Avisa a todos los iPhone que tienen la tarjeta que hay una versión nueva. */
export async function pushPassUpdate(serial) {
  const tokens = tokensFor.all(serial);
  await Promise.all(tokens.map(async (token) => {
    const r = await send(token);
    if (r.status === 410 || (r.status === 400 && r.body.includes('BadDeviceToken'))) dropToken.run(token);
    else if (r.status !== 200) console.error(`[apns] ${serial}: ${r.status} ${r.body}`);
  }));
  return tokens.length;
}
