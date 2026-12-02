// Crea o actualiza la clase de Google Wallet. Correr una vez y cada que cambie el nombre, logo o color.
import { googleEnabled, upsertClass, classId } from '../src/google/wallet.js';

if (!googleEnabled) {
  console.error('Google Wallet no está configurado: revisa GOOGLE_ISSUER_ID y GOOGLE_SERVICE_ACCOUNT_FILE en .env');
  process.exit(1);
}
try {
  console.log(`Clase ${classId()} ${await upsertClass()}.`);
} catch (e) {
  console.error('Error:', e.response?.status, JSON.stringify(e.response?.data || e.message, null, 2));
  process.exit(1);
}
