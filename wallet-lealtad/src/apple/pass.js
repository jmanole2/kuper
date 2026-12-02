import fs from 'node:fs';
import { PKPass } from 'passkit-generator';
import { config, env } from '../config.js';
import { summary } from '../loyalty.js';
import { applePassImages, cssRgb } from '../images.js';

const a = env.apple;
export const appleEnabled = Boolean(
  a.passTypeId && a.teamId && [a.certPath, a.keyPath, a.wwdrPath].every((p) => p && fs.existsSync(p)),
);

let certs;
function certificates() {
  certs ??= {
    wwdr: fs.readFileSync(a.wwdrPath),
    signerCert: fs.readFileSync(a.certPath),
    signerKey: fs.readFileSync(a.keyPath),
    signerKeyPassphrase: a.keyPassphrase,
  };
  return certs;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function programText() {
  const lines = config.rewards.map((r) => `• ${plural(r.stamps, 'sello', 'sellos')}: ${r.name}`);
  return `Recibe un sello en cada visita.\n${lines.join('\n')}\nAl completar ${config.stampsPerCard} sellos empiezas una tarjeta nueva.`;
}

/** Genera el .pkpass firmado del cliente. */
export async function buildApplePass(customer) {
  if (!appleEnabled) throw new Error('Apple Wallet no está configurado.');
  const s = summary(customer);
  const pass = new PKPass(await applePassImages(s.stamps), certificates(), {
    formatVersion: 1,
    passTypeIdentifier: a.passTypeId,
    teamIdentifier: a.teamId,
    serialNumber: customer.serial,
    authenticationToken: customer.auth_token,
    webServiceURL: `${env.baseUrl}/apple`,
    organizationName: config.business.name,
    description: `Tarjeta de lealtad ${config.business.name}`,
    backgroundColor: cssRgb(config.colors.background),
    foregroundColor: cssRgb(config.colors.foreground),
    labelColor: cssRgb(config.colors.label),
    sharingProhibited: true,
  });
  pass.type = 'storeCard';

  pass.headerFields.push({ key: 'stamps', label: 'SELLOS', value: `${s.stamps}/${s.perCard}` });
  pass.secondaryFields.push(
    { key: 'next', label: 'HASTA PRÓX. PREMIO', value: plural(s.next.remaining, 'sello', 'sellos') },
    {
      key: 'available', label: 'PREMIOS DISPONIBLES',
      value: plural(s.available.length, 'premio', 'premios'), textAlignment: 'PKTextAlignmentRight',
    },
  );
  pass.auxiliaryFields.push({ key: 'member', label: 'CLIENTE', value: s.name });

  pass.backFields.push(
    // Cambiar este campo hace que iOS muestre el texto como notificación.
    { key: 'news', label: 'Última actividad', value: s.message, changeMessage: '%@' },
    {
      key: 'rewards', label: 'Tus premios',
      value: s.available.length ? s.available.map((r) => `• ${r.name}`).join('\n') : 'Aún no tienes premios. ¡Sigue juntando sellos!',
    },
    { key: 'program', label: 'Cómo funciona', value: programText() },
    { key: 'terms', label: 'Términos', value: config.terms },
    ...[
      config.business.address && { key: 'address', label: 'Dirección', value: config.business.address },
      config.business.phone && { key: 'phone', label: 'Teléfono', value: config.business.phone },
      config.business.website && { key: 'web', label: 'Sitio', value: config.business.website },
    ].filter(Boolean),
  );

  pass.setBarcodes({
    message: customer.serial,
    format: 'PKBarcodeFormatQR',
    messageEncoding: 'iso-8859-1',
    altText: customer.serial.slice(-6).toUpperCase(),
  });

  return pass.getAsBuffer();
}
