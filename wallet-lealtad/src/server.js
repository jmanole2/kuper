import path from 'node:path';
import express from 'express';
import { ROOT, config, env, assetPath, hasAsset } from './config.js';
import * as loyalty from './loyalty.js';
import { LoyaltyError } from './loyalty.js';
import { appleEnabled, buildApplePass } from './apple/pass.js';
import { router as appleWebService } from './apple/webservice.js';
import { googleEnabled, saveUrl } from './google/wallet.js';
import { googleHero, googleLogo } from './images.js';
import { cardChanged } from './notify.js';
import { login, logout, requireStaff } from './auth.js';
import { cardPage } from './pages.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Busca la tarjeta por serie y verifica el token de la liga pública. */
function customerFromLink(req) {
  const c = loyalty.getBySerial(req.params.serial);
  if (!c || req.query.t !== c.auth_token) throw new LoyaltyError('not_found', 'Tarjeta no encontrada.', 404);
  return c;
}
const cardLink = (c) => `/tarjeta/${c.serial}?t=${c.auth_token}`;

// ---------- Público ----------
app.get('/health', (req, res) => res.json({ ok: true, apple: appleEnabled, google: googleEnabled }));
app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));
app.get('/vendor/jsQR.js', (req, res) => res.sendFile(path.join(ROOT, 'node_modules/jsqr/dist/jsQR.js')));

app.get('/brand/:file', (req, res) => {
  const file = req.params.file;
  if (!['logo.png', 'building.png'].includes(file) || !hasAsset(file)) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=86400').sendFile(assetPath(file));
});

app.get('/api/program', (req, res) => res.json({
  hasBuilding: hasAsset('building.png'),
  hasLogo: hasAsset('logo.png') && Boolean(config.showLogoOnPages),
  business: config.business.name, privacyUrl: config.business.privacyUrl || '', stampsPerCard: config.stampsPerCard, rewards: config.rewards, colors: config.colors,
}));

const signups = new Map(); // ip -> [timestamps]
app.post('/api/signup', express.json(), (req, res) => {
  const recent = (signups.get(req.ip) || []).filter((t) => Date.now() - t < 60 * 60_000);
  if (recent.length >= 10) return res.status(429).json({ error: 'Demasiados registros desde esta conexión. Intenta más tarde.' });
  if (!req.body?.accept) return res.status(400).json({ error: 'Acepta el aviso de privacidad para continuar.' });
  const c = loyalty.createCustomer(req.body);
  signups.set(req.ip, [...recent, Date.now()]);
  res.status(201).json({ url: cardLink(c) });
});

app.get('/tarjeta/:serial', (req, res) => {
  const c = customerFromLink(req);
  res.type('html').send(cardPage(c, { appleEnabled, googleEnabled }));
});

app.get('/apple/pass/:serial', asyncRoute(async (req, res) => {
  const c = customerFromLink(req);
  if (!appleEnabled) throw new LoyaltyError('apple_off', 'Apple Wallet no está disponible por ahora.', 503);
  res.set({
    'Content-Type': 'application/vnd.apple.pkpass',
    'Content-Disposition': 'attachment; filename="tarjeta.pkpass"',
    'Cache-Control': 'no-store',
  });
  res.send(await buildApplePass(c));
}));

app.get('/google/save/:serial', (req, res) => {
  const c = customerFromLink(req);
  if (!googleEnabled) throw new LoyaltyError('google_off', 'Google Wallet no está disponible por ahora.', 503);
  res.redirect(saveUrl(c));
});

app.get('/img/hero/:n.png', asyncRoute(async (req, res) => {
  const n = Number(req.params.n);
  if (!Number.isInteger(n) || n < 0 || n > config.stampsPerCard) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=86400').type('png').send(await googleHero(n));
}));
app.get('/img/google-logo.png', asyncRoute(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400').type('png').send(await googleLogo());
}));

app.use('/apple', appleWebService);

// ---------- Panel del negocio ----------
const staff = express.Router();
staff.use(express.json());
staff.post('/login', login);
staff.post('/logout', logout);
staff.use(requireStaff);

function view(c) {
  return { serial: c.serial, phone: c.phone, ...loyalty.summary(c), history: loyalty.history(c, 8), cardUrl: cardLink(c) };
}

staff.get('/customer', (req, res) => {
  const c = loyalty.find(req.query.q);
  if (!c) throw new LoyaltyError('not_found', 'No se encontró la tarjeta. Revisa el teléfono o el código.', 404);
  res.json(view(c));
});

staff.post('/stamp', (req, res) => {
  const { customer, earned } = loyalty.addStamp(req.body?.serial, { force: Boolean(req.body?.force) });
  cardChanged(customer, { notify: earned.length > 0 });
  res.json({ ...view(customer), earned });
});

staff.post('/undo', (req, res) => {
  const { customer } = loyalty.undoLastStamp(req.body?.serial);
  cardChanged(customer);
  res.json(view(customer));
});

staff.post('/redeem', (req, res) => {
  const { customer, reward } = loyalty.redeemReward(req.body?.serial, req.body?.rewardId);
  cardChanged(customer);
  res.json({ ...view(customer), redeemed: reward });
});

staff.get('/stats', (req, res) => res.json(loyalty.stats()));
app.use('/api/staff', staff);

// ---------- Errores ----------
app.use((err, req, res, next) => {
  if (err instanceof LoyaltyError) {
    if (req.accepts(['json', 'html']) === 'html' && !req.path.startsWith('/api/')) {
      return res.status(err.status).type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;padding:32px"><h2>${err.message}</h2><p><a href="/">Volver</a></p>`);
    }
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  console.error(err);
  res.status(500).json({ error: 'Error interno. Intenta de nuevo.' });
});

app.listen(env.port, () => {
  console.log(`Lealtad ${config.business.name} en ${env.baseUrl} (puerto ${env.port})`);
  console.log(`Apple Wallet: ${appleEnabled ? 'listo' : 'NO configurado'} · Google Wallet: ${googleEnabled ? 'listo' : 'NO configurado'}`);
});
