import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* sin .env: se usan las variables del entorno */ }

// Carpeta del cliente (config.json + assets/). Por defecto, la raíz del proyecto.
export const CLIENT_DIR = path.resolve(ROOT, process.env.CLIENT_DIR || '.');

const configFile = [path.join(CLIENT_DIR, 'config.json'), path.join(ROOT, 'config.json'), path.join(ROOT, 'config.example.json')]
  .find((f) => fs.existsSync(f));

/** Ruta de una imagen: primero la del cliente, si no la de ejemplo en assets/. */
export function assetPath(name) {
  const own = path.join(CLIENT_DIR, 'assets', name);
  return fs.existsSync(own) ? own : path.join(ROOT, 'assets', name);
}
export const hasAsset = (name) => fs.existsSync(assetPath(name));

export const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
config.rewards = [...config.rewards].sort((a, b) => a.stamps - b.stamps);

// Zona horaria del negocio: define qué es "hoy" (un sello por día, estadísticas del día).
config.timezone ||= 'America/Mexico_City';
process.env.TZ = config.timezone;

const bad = config.rewards.find((r) => r.stamps < 1 || r.stamps > config.stampsPerCard);
if (bad) throw new Error(`Premio "${bad.name}" pide ${bad.stamps} sellos; debe estar entre 1 y stampsPerCard (${config.stampsPerCard}).`);
if (config.stampsPerCard < 1 || config.stampsPerCard > 12) throw new Error('stampsPerCard debe estar entre 1 y 12.');

const resolve = (p) => (p ? path.resolve(ROOT, p) : '');

export const env = {
  baseUrl: (process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, ''),
  port: Number(process.env.PORT || 3000),
  dataDir: resolve(process.env.DATA_DIR || './data'),
  staffPin: process.env.STAFF_PIN || '',
  sessionSecret: process.env.SESSION_SECRET || '',
  apple: {
    passTypeId: process.env.APPLE_PASS_TYPE_ID || '',
    teamId: process.env.APPLE_TEAM_ID || '',
    certPath: resolve(process.env.APPLE_CERT_PATH),
    keyPath: resolve(process.env.APPLE_KEY_PATH),
    keyPassphrase: process.env.APPLE_KEY_PASSPHRASE || undefined,
    wwdrPath: resolve(process.env.APPLE_WWDR_PATH),
    apnsHost: process.env.APNS_HOST || 'https://api.push.apple.com',
  },
  google: {
    issuerId: process.env.GOOGLE_ISSUER_ID || '',
    classSuffix: process.env.GOOGLE_CLASS_SUFFIX || 'lealtad',
    serviceAccountFile: resolve(process.env.GOOGLE_SERVICE_ACCOUNT_FILE),
  },
};

if (!env.staffPin || !env.sessionSecret) {
  throw new Error('Faltan STAFF_PIN y/o SESSION_SECRET en el .env');
}

fs.mkdirSync(env.dataDir, { recursive: true });
