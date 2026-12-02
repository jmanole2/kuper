import { appleEnabled } from './apple/pass.js';
import { pushPassUpdate } from './apple/apns.js';
import { googleEnabled, updateGoogleObject } from './google/wallet.js';

/** Propaga un cambio de la tarjeta a Apple y Google sin bloquear la respuesta al panel. */
export function cardChanged(customer, { notify = false } = {}) {
  if (appleEnabled) {
    pushPassUpdate(customer.serial).catch((e) => console.error('[apple] push:', e.message));
  }
  if (googleEnabled) {
    updateGoogleObject(customer, { notify }).catch((e) =>
      console.error('[google] update:', e.response?.status, JSON.stringify(e.response?.data?.error?.message || e.message)));
  }
}
