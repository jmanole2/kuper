// "Conectar WhatsApp" (Embedded Signup de Meta con la app de Kuper como Tech Provider).
// El cliente inicia sesión en Meta desde el panel y elige su número; aquí:
//   1. se cambia el código por el token del negocio (META_APP_ID + META_APP_SECRET de la app de Kuper);
//   2. se le pasa al agente del cliente (token, número, verify token y secreto de la app) por /panel/whatsapp;
//   3. se suscribe la cuenta de WhatsApp a la app, con los mensajes dirigidos al webhook de SU agente;
//   4. si es un número nuevo se registra con un PIN; si es coexistencia (sigue usando la app de WhatsApp
//      Business) se pide sincronizar sus contactos.
// El token y el PIN se guardan cifrados en las credenciales del cliente.
import crypto from 'node:crypto';
import { config } from './config.js';
import * as db from './db.js';
import { llamarAgente, esLocal } from './agente.js';

export const hooks = { fetch: null }; // pruebas
const GRAPH = () => `https://graph.facebook.com/${config.whatsappApp.graph}`;

export const configurado = () => Boolean(config.whatsappApp.id && config.whatsappApp.configId && config.whatsappApp.secret);

async function graph(method, ruta, { token, body, query } = {}) {
  const url = new URL(`${GRAPH()}/${ruta}`);
  for (const [k, v] of Object.entries(query || {})) url.searchParams.set(k, v);
  const r = await (hooks.fetch || fetch)(url, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || `Meta respondió ${r.status}`);
  return j;
}

/** Estado para mostrar en el panel (sin token ni PIN). */
export function estado(client) {
  const w = db.clientCredentials(client).whatsapp;
  return w?.phone_id ? { conectado: true, numero: w.numero || '', nombre: w.nombre || '', coexistencia: !!w.coexistencia, conectado_at: w.conectado_at, phone_id: w.phone_id, waba_id: w.waba_id } : { conectado: false };
}

/** Respaldo: si la ventana de Meta no avisó qué cuenta y número se eligieron, se le pregunta a Meta qué compartió el negocio
 *  con la app (debug_token → cuentas de WhatsApp con permiso) y sus números. Si hay uno solo, se usa ese. */
/** Solo para el negocio dueño de la app (acceso estándar): conectar con un token de usuario del sistema de su propio
 *  portafolio, la cuenta de WhatsApp y el número. No toca el agente ni el webhook: solo da acceso al panel. */
export async function conectarConToken(client, { token, waba_id, phone_number_id }) {
  const t = String(token || '').replace(/["'\s]/g, ''), waba = String(waba_id || '').replace(/\D/g, '').slice(0, 25), phone = String(phone_number_id || '').replace(/\D/g, '').slice(0, 25);
  if (!t || !waba || !phone) throw new Error('Pega el token, el ID de la cuenta de WhatsApp y el ID del número.');
  const p = await graph('GET', phone, { token: t, query: { fields: 'id,display_phone_number,verified_name' } }).catch((e) => { throw new Error(`Meta no aceptó el token para ese número: ${e.message}`); });
  await graph('GET', `${waba}/message_templates`, { token: t, query: { limit: '1' } }).catch((e) => { throw new Error(`El token no tiene acceso a esa cuenta de WhatsApp: ${e.message}`); });
  const prev = db.clientCredentials(db.getClient(client.id)).whatsapp || {};
  db.updateClient(client.id, { credentials: { ...db.clientCredentials(db.getClient(client.id)), whatsapp: { ...prev, waba_id: waba, phone_id: phone, token: t, solo_panel: true,
    numero: p.display_phone_number || '', nombre: p.verified_name || '', conectado_at: new Date().toISOString() } } });
  db.logEvent({ clientId: client.id, tipo: 'whatsapp_conectado', detalle: `${p.display_phone_number || phone} (token de usuario del sistema, solo panel)` });
  return { numero: p.display_phone_number || phone, nombre: p.verified_name || '' };
}

export async function resolverActivos(token, { numero = '' } = {}) {
  const dbg = await graph('GET', 'debug_token', { query: { input_token: token, access_token: `${config.whatsappApp.id}|${config.whatsappApp.secret}` } });
  const scopes = dbg.data?.granular_scopes || [];
  // Diagnóstico sin datos sensibles: qué permisos trae el token y a cuántas cuentas aplica cada uno.
  console.log(`[whatsapp signup] token: ${JSON.stringify({ tipo: dbg.data?.type || '', valido: !!dbg.data?.is_valid, permisos: scopes.map((s) => `${s.scope}:${(s.target_ids || []).length}`) })}`);
  const wabas = [...new Set(scopes.filter((s) => /^whatsapp_business_(management|messaging)$/.test(s.scope)).flatMap((s) => s.target_ids || []))];
  if (!wabas.length) throw new Error('Meta no compartió ninguna cuenta de WhatsApp con Kuper. En la ventana de Meta elige tu cuenta de WhatsApp Business y tu número, y termina todos los pasos.');
  const numeros = [];
  for (const w of wabas.slice(0, 10)) {
    const j = await graph('GET', `${w}/phone_numbers`, { token, query: { fields: 'id,display_phone_number,verified_name' } }).catch(() => ({ data: [] }));
    for (const p of j.data || []) numeros.push({ waba_id: w, phone_number_id: p.id, numero: p.display_phone_number || '', nombre: p.verified_name || '' });
  }
  const limpio = (x) => String(x || '').replace(/\D/g, '');
  const elegido = numero ? numeros.filter((n) => limpio(n.numero).endsWith(limpio(numero).slice(-10))) : numeros;
  if (elegido.length === 1) return elegido[0];
  if (!numeros.length) throw new Error('Tu cuenta de WhatsApp todavía no tiene un número. En la ventana de Meta agrega y verifica el número.');
  const e = new Error(`Compartiste ${numeros.length} números con Kuper (${numeros.map((n) => n.numero).join(', ')}). Escribe abajo cuál quieres conectar y vuelve a intentarlo.`);
  e.numeros = numeros;
  throw e;
}

/** Dirección de la ventana de Meta (sin el SDK del navegador): regresa a una dirección fija del panel, que es la misma
 *  con la que después se canjea la autorización (así Meta no rechaza el código por la dirección de regreso). */
export function urlAutorizacion({ redirect, state, coexistencia = false }) {
  const extras = { setup: {}, sessionInfoVersion: '3', ...(coexistencia ? { featureType: 'whatsapp_business_app_onboarding' } : {}) };
  const q = new URLSearchParams({ client_id: config.whatsappApp.id, config_id: config.whatsappApp.configId, response_type: 'code', override_default_response_type: 'true',
    redirect_uri: redirect, state, extras: JSON.stringify(extras) });
  return `https://www.facebook.com/${config.whatsappApp.graph}/dialog/oauth?${q}`;
}

export async function conectar(client, { code, waba_id, phone_number_id, evento = '', numero = '', pagina = '', redirect = '' } = {}) {
  if (!configurado()) throw new Error('Falta configurar la app de Meta de Kuper en el panel (META_APP_ID, META_CONFIG_ID y META_APP_SECRET).');
  const creds = db.clientCredentials(client);
  if (!creds.agente_url || !creds.api_key) throw new Error('Primero pon la URL del agente de WhatsApp de esta marca (Configuración).');
  let waba = String(waba_id || '').replace(/\D/g, '').slice(0, 25), phone = String(phone_number_id || '').replace(/\D/g, '').slice(0, 25);
  if (!code) throw new Error('Meta no regresó la autorización. Intenta otra vez y termina todos los pasos de la ventana.');
  const coexistencia = /WHATSAPP_BUSINESS_APP_ONBOARDING/.test(String(evento)) || String(evento) === 'coexistencia';

  // 1. Código -> token del negocio.
  // Con el SDK de Meta en el navegador, Meta puede pedir la misma dirección de regreso con la que abrió la ventana: se prueba
  // sin ella y con la de la página del botón (solo direcciones del propio panel).
  const base = String(config.publicBaseUrl || '').replace(/\/+$/, '');
  const pag = /^https:\/\/[^\s]+$/.test(pagina) && base && pagina.startsWith(base) ? pagina.split('#')[0] : '';
  const intentos = redirect ? [redirect] : [null, pag, pag && (pag.endsWith('/') ? pag.slice(0, -1) : `${pag}/`), base && `${base}/`].filter((x, i, a) => x !== '' && a.indexOf(x) === i);
  let token = null, ultimo = null;
  for (const redirect of intentos) {
    try {
      ({ access_token: token } = await graph('GET', 'oauth/access_token', { query: { client_id: config.whatsappApp.id, client_secret: config.whatsappApp.secret, code, ...(redirect ? { redirect_uri: redirect } : {}) } }));
      break;
    } catch (e) { ultimo = e; if (!/redirect_uri/i.test(e.message)) throw e; }
  }
  if (!token) throw ultimo || new Error('Meta no regresó el token. Intenta otra vez.');
  // La ventana no avisó la cuenta y el número: se le pregunta a Meta qué se compartió.
  if (!waba || !phone) { const r = await resolverActivos(token, { numero }); waba = r.waba_id; phone = r.phone_number_id; }
  else {
    // IDs escritos a mano (o enviados por la ventana): se comprueba que el token sí tenga acceso a ese número.
    const p = await graph('GET', phone, { token, query: { fields: 'id,display_phone_number' } }).catch((e) => { throw new Error(`El token de Meta no tiene acceso a ese número (${e.message}). Revisa el ID del número y que esté en esa cuenta de WhatsApp.`); });
    if (!p.id && !p.display_phone_number) throw new Error('No encontré ese número en Meta. Revisa el ID del número.');
  }
  const verify = crypto.randomBytes(18).toString('hex');

  // 2. El agente recibe la conexión antes de suscribir (Meta verifica su webhook con este verify token).
  //    Un agente viejo que no sabe recibirla (responde "no encontrado") ya tiene su número funcionando con sus propias
  //    claves: entonces solo se guarda el acceso en el panel (plantillas y campañas) y NO se toca el agente ni el número.
  let soloPanel = false;
  try { await llamarAgente(client, 'POST', '/whatsapp', { token, phone_id: phone, waba_id: waba, verify_token: verify, app_secret: config.whatsappApp.secret }); }
  catch (e) { if (e.code === 'no_encontrado' || /no ha escrito al agente|404/.test(e.message)) soloPanel = true; else throw e; }

  let pin = creds.whatsapp?.pin || String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const avisos = [];
  if (soloPanel) {
    avisos.push('Tu agente ya contestaba en este número: no se cambió nada en él; el panel ahora puede ver y crear tus plantillas y mandar campañas.');
    pin = creds.whatsapp?.pin || null;
  } else {
  // 3. Mensajes de esta cuenta -> webhook de su agente.
  await graph('POST', `${waba}/subscribed_apps`, { token, body: { override_callback_uri: `${esLocal(creds.agente_url) ? `${base}/agente-wa/${client.slug}` : creds.agente_url.replace(/\/+$/, '')}/webhook`, verify_token: verify } });

  // 4. Número nuevo: registrarlo. Coexistencia: ya está registrado en la app; se sincronizan sus contactos.
  if (coexistencia && client.config?.acuses) { // número personal: no se piden sus contactos ni sus chats
    pin = creds.whatsapp?.pin || null;
  } else if (coexistencia) {
    // Contactos y luego el historial de chats (Meta solo deja pedirlos en las primeras 24 horas, una vez cada uno).
    for (const [tipo, que] of [['smb_app_state_sync', 'los contactos'], ['history', 'el historial de chats']]) {
      try { await graph('POST', `${phone}/smb_app_data`, { token, body: { messaging_product: 'whatsapp', sync_type: tipo } }); }
      catch (e) { avisos.push(`No se pudo pedir ${que} (${e.message}).`); }
    }
    pin = creds.whatsapp?.pin || null;
  } else {
    try { await graph('POST', `${phone}/register`, { token, body: { messaging_product: 'whatsapp', pin } }); }
    catch (e) { avisos.push(`El número no se pudo registrar todavía (${e.message}).`); }
  }
  }
  const info = await graph('GET', phone, { token, query: { fields: 'display_phone_number,verified_name' } }).catch(() => ({}));

  db.updateClient(client.id, { credentials: { ...db.clientCredentials(db.getClient(client.id)), whatsapp: {
    waba_id: waba, phone_id: phone, token, pin, coexistencia, solo_panel: soloPanel, numero: info.display_phone_number || '', nombre: info.verified_name || '', conectado_at: new Date().toISOString() } } });
  db.logEvent({ clientId: client.id, tipo: 'whatsapp_conectado', detalle: `${info.display_phone_number || phone}${coexistencia ? ' (coexistencia)' : ''}` });
  return { numero: info.display_phone_number || phone, nombre: info.verified_name || '', coexistencia, avisos };
}

/** Pide a Meta (otra vez) los contactos y el historial de la app, con la conexión ya guardada. Solo sirve en las
 *  primeras 24 horas después de conectar con coexistencia, y Meta acepta cada uno una sola vez. */
export async function pedirHistorial(client, tipos = ['smb_app_state_sync', 'history']) {
  const w = db.clientCredentials(client).whatsapp || {};
  if (!w.token || !w.phone_id) throw new Error('Esta marca no tiene WhatsApp conectado en el panel.');
  const out = {};
  for (const tipo of tipos) {
    try { const r = await graph('POST', `${w.phone_id}/smb_app_data`, { token: w.token, body: { messaging_product: 'whatsapp', sync_type: tipo } }); out[tipo] = { ok: true, id: r.request_id || null }; }
    catch (e) { out[tipo] = { ok: false, error: e.message }; }
  }
  db.logEvent({ clientId: client.id, tipo: 'whatsapp_historial_pedido', detalle: JSON.stringify(out).slice(0, 300) });
  return out;
}
