// Google Wallet API (tarjetas de lealtad): https://developers.google.com/wallet/retail/loyalty-cards
import crypto from 'node:crypto';
import fs from 'node:fs';
import { JWT } from 'google-auth-library';
import { config, env } from '../config.js';
import { summary } from '../loyalty.js';
import { programText } from '../apple/pass.js';

const g = env.google;
const API = 'https://walletobjects.googleapis.com/walletobjects/v1';

export const googleEnabled = Boolean(g.issuerId && g.serviceAccountFile && fs.existsSync(g.serviceAccountFile));

let credentials;
let client;
const creds = () => (credentials ??= JSON.parse(fs.readFileSync(g.serviceAccountFile, 'utf8')));
async function api() {
  client ??= new JWT({
    email: creds().client_email,
    key: creds().private_key,
    scopes: ['https://www.googleapis.com/auth/wallet_object.issuer'],
  });
  return client;
}

export const classId = () => `${g.issuerId}.${g.classSuffix}`;
const objectId = (c) => `${g.issuerId}.${c.serial}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function loyaltyClass() {
  return {
    id: classId(),
    issuerName: config.business.name,
    programName: 'Tarjeta de lealtad',
    programLogo: {
      sourceUri: { uri: `${env.baseUrl}/img/google-logo.png` },
      contentDescription: { defaultValue: { language: 'es', value: config.business.name } },
    },
    hexBackgroundColor: config.colors.background,
    countryCode: 'MX',
    reviewStatus: 'UNDER_REVIEW',
    multipleDevicesAndHoldersAllowedStatus: 'ONE_USER_ALL_DEVICES',
    ...(config.business.website && {
      homepageUri: { uri: config.business.website, description: config.business.name },
    }),
  };
}

export function loyaltyObject(c) {
  const s = summary(c);
  return {
    id: objectId(c),
    classId: classId(),
    state: 'ACTIVE',
    accountId: c.serial.slice(-6).toUpperCase(),
    accountName: s.name,
    loyaltyPoints: { label: 'Sellos', balance: { string: `${s.stamps}/${s.perCard}` } },
    secondaryLoyaltyPoints: { label: 'Premios disponibles', balance: { int: s.available.length } },
    barcode: { type: 'QR_CODE', value: c.serial, alternateText: c.serial.slice(-6).toUpperCase() },
    heroImage: {
      sourceUri: { uri: `${env.baseUrl}/img/hero/${s.stamps}.png?v=${config.stampsPerCard}` },
      contentDescription: { defaultValue: { language: 'es', value: `${s.stamps} de ${s.perCard} sellos` } },
    },
    textModulesData: [
      { id: 'next', header: 'Hasta próximo premio', body: `${plural(s.next.remaining, 'sello', 'sellos')} para ${s.next.name}` },
      {
        id: 'rewards', header: 'Tus premios',
        body: s.available.length ? s.available.map((r) => `• ${r.name}`).join('\n') : 'Aún no tienes premios. ¡Sigue juntando sellos!',
      },
      { id: 'news', header: 'Última actividad', body: s.message },
      { id: 'program', header: 'Cómo funciona', body: programText() },
      { id: 'terms', header: 'Términos', body: config.terms },
    ],
  };
}

const b64url = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

/** Liga "Agregar a Google Wallet": un JWT firmado que crea el objeto al guardarlo. */
export function saveUrl(c) {
  const { client_email, private_key } = creds();
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: client_email,
    aud: 'google',
    typ: 'savetowallet',
    iat: Math.floor(Date.now() / 1000),
    origins: [env.baseUrl],
    payload: { loyaltyObjects: [loyaltyObject(c)] },
  };
  const unsigned = `${b64url(header)}.${b64url(payload)}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), private_key).toString('base64url');
  return `https://pay.google.com/gp/v/save/${unsigned}.${signature}`;
}

/** Actualiza la tarjeta en Google Wallet. Si el cliente aún no la guarda, no hace nada. */
export async function updateGoogleObject(c, { notify = false } = {}) {
  const http = await api();
  const id = encodeURIComponent(objectId(c));
  try {
    await http.request({ url: `${API}/loyaltyObject/${id}`, method: 'PUT', data: loyaltyObject(c) });
  } catch (e) {
    if (e.response?.status === 404) return false;
    throw e;
  }
  if (notify) {
    // Google limita las notificaciones por tarjeta al día; si se rebasa, solo se omite el aviso.
    await http.request({
      url: `${API}/loyaltyObject/${id}/addMessage`,
      method: 'POST',
      data: { message: { id: `m${Date.now()}`, header: config.business.name, body: summary(c).message, messageType: 'TEXT_AND_NOTIFY' } },
    }).catch((e) => console.warn('[google] aviso omitido:', e.response?.status || e.message));
  }
  return true;
}

/** Crea o actualiza la clase (la "plantilla" de la tarjeta). */
export async function upsertClass() {
  const http = await api();
  const body = loyaltyClass();
  try {
    await http.request({ url: `${API}/loyaltyClass/${encodeURIComponent(body.id)}`, method: 'GET' });
    await http.request({ url: `${API}/loyaltyClass/${encodeURIComponent(body.id)}`, method: 'PUT', data: body });
    return 'actualizada';
  } catch (e) {
    if (e.response?.status !== 404) throw e;
    await http.request({ url: `${API}/loyaltyClass`, method: 'POST', data: body });
    return 'creada';
  }
}
