// Servidor web: panel de agencia (/admin), portal de aprobación del cliente (/p/:token)
// y archivos de medios públicos (/media) que Instagram/Facebook descargan al publicar.
import { LINEAS } from './animator/lineas.js';
import * as metaRouter from './metaRouter.js';
import { esLocal as esAgenteLocal } from './agente.js';
import nodeCrypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, mediaDir, mediaUrl } from './config.js';
import * as db from './db.js';
import * as pipe from './pipeline.js';
import { sign, unsign, safeEqual, randomToken, hashPassword, verifyPassword, tempPassword, encrypt, decrypt } from './crypto.js';
import { freqDays } from './schedule.js';
import * as V from './web/views.js';
import { checkConnections } from './publishers/check.js';
import { sendTestDigest } from './notify.js';
import * as agenda from './agenda/index.js';
import { pulse } from './pulse.js';
import * as plan from './plan.js';
import * as billing from './billing.js';
import * as metricas from './metricas.js';
import { reportePage } from './web/reporte.js';
import * as agente from './agente.js';
import * as conoc from './conocimiento.js';
import * as seg from './seguridad.js';
import * as blog from './blog.js';
import * as campanas from './campanas.js';
import { parsePaletas } from './rotacion.js';
import * as avisosAgente from './avisos-agente.js';
import * as confirmacion from './confirmacion.js';
import * as facturacion from './facturacion.js';
import * as llamadas from './llamadas.js';
import * as salas from './salas.js';
import * as prospeccion from './prospeccion.js';
import { feedHtml } from './web/control.js';
import { inicioPage, privacidadPage, terminosPage } from './web/publico.js';
import * as embudo from './embudo.js';
import * as waSignup from './whatsappSignup.js';
import * as importar from './importar.js';
import * as limpieza from './limpieza.js';
import * as airtable from './airtable.js';
import * as historialWa from './historialWa.js';
import * as comentarios from './engage/comentarios.js';
import * as difusion from './difusion.js';
import * as recordatorios from './recordatorios.js';
import * as paises from './paises.js';
import { numerosEnCifras } from './numeros.js';
import * as docs from './documentos.js';
import * as cupones from './cupones.js';
import * as cobros from './pagos-clientes.js';
import * as correo from './correo.js';
import * as copiloto from './copiloto.js';
import * as sitioweb from './sitioweb.js';
import * as ayuda from './ayuda.js';
import * as pruebasAgente from './pruebas-agente.js';
import * as anuncios from './anuncios.js';
import * as fechas from './fechas.js';
import * as carritos from './carritos.js';
import * as pedidos from './pedidos.js';
import * as atribucion from './atribucion.js';
import * as equipo from './equipo.js';
import * as traspasos from './traspasos.js';
import * as resumenDiario from './resumen-diario.js';
import * as acuses from './acuses.js';
import * as avisosReserva from './avisos-reserva.js';
import * as push from './push.js';
import * as asistente from './asistente.js';
import * as temasIA from './temas-ia.js';
import { fichaLead, documentosCard } from './web/embudo.js';
import { html } from './web/html.js';
import { tiktokAuthUrl, exchangeTikTokCode, revokeTikTok, tiktokConfigured, freshTikTokCreds, tiktokCreatorInfo } from './publishers/tiktok.js';

// Los videos de TikTok por aprobar muestran la cuenta y sus opciones (las pide TikTok antes de publicar).
async function withTikTokInfo(client, posts) {
  const pend = posts.filter((p) => p.plataforma === 'tiktok' && p.status === 'pendiente');
  if (!pend.length) return posts;
  let info;
  try {
    const creds = db.clientCredentials(client);
    const tk = await freshTikTokCreds(creds.tiktok, (nuevo) => db.updateClient(client.id, { credentials: { ...creds, tiktok: nuevo } }));
    info = await tiktokCreatorInfo(tk.access_token);
  } catch (e) { info = { error: e.message }; }
  for (const p of pend) p.tiktokInfo = info;
  return posts;
}

const enCurso = new Set(); // un resumen de la mañana a la vez por marca
export function createApp() {
  // Etapas "solo equipo" del embudo: se le avisa al agente quién atiende al lead.
  embudo.hooks.control = (client, lead, humano) => {
    if (!agente.agenteConfigurado(client) || (!lead.telefono && !lead.usuario)) return;
    agente.llamarAgente(client, 'POST', '/control', { ...agente.identidad(lead), humano }, { timeout: 8000 })
      .catch((e) => db.logEvent({ clientId: client.id, tipo: 'control_etapa_error', detalle: e.message }));
  };
  db.getDb();
  const app = express();
  app.disable('x-powered-by');
  seg.ensureTables();
  app.use(seg.cabeceras);
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));
  app.use(['/admin', '/app', '/entrar', '/salir', '/p', '/agendar'], seg.mismoOrigen);
  app.use('/media', express.static(mediaDir(), { maxAge: '1h', fallthrough: false }));
  // Tipografía del panel (Inter Tight, la misma de los videos), servida localmente.
  app.use('/lineas', express.static(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'lineas'), { maxAge: '1d', fallthrough: false }));
  app.use('/fonts', express.static(path.join(path.dirname(fileURLToPath(import.meta.resolve('@fontsource/inter-tight/package.json'))), 'files'), { maxAge: '30d', fallthrough: false }));
  app.get('/salud', (_req, res) => res.json({ ok: true }));
  // App instalable (PWA): manifiesto, íconos y service worker (avisos al celular y página sin conexión).
  const dirApp = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'app');
  app.get('/manifest.webmanifest', (_req, res) => res.type('application/manifest+json').send(JSON.stringify({
    name: 'Kuper · Panel', short_name: 'Kuper', start_url: '/app', scope: '/', display: 'standalone', background_color: '#121110', theme_color: '#121110', lang: 'es-MX',
    icons: [{ src: '/app-icono-192.png', sizes: '192x192', type: 'image/png' }, { src: '/app-icono-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/app-icono-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] })));
  for (const n of ['192', '512', '512-maskable']) app.get(`/app-icono-${n}.png`, (_req, res) => res.set('Cache-Control', 'public, max-age=604800').sendFile(path.join(dirApp, `icono-${n}.png`)));
  app.get('/sw.js', (_req, res) => res.type('text/javascript').set({ 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' }).send(`
const SIN_RED = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#121110;color:#f4f0e8;font:17px system-ui;text-align:center;padding:24px"><div><div style="font-size:44px">📡</div><p>Sin conexión. Revisa tu internet y vuelve a intentar.</p></div></body>';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => { if (e.request.mode === 'navigate' && e.request.method === 'GET') e.respondWith(fetch(e.request).catch(() => new Response(SIN_RED, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))); });
self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(Promise.all([self.registration.showNotification(d.titulo || 'Kuper', { body: d.texto || '', icon: '/app-icono-192.png', badge: '/app-icono-192.png', tag: d.tag, renotify: !!d.tag, requireInteraction: !!d.urgente, data: { url: d.url || '/app' } }), self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => ws.forEach((w) => w.postMessage('kuper-aviso')))])); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const url = e.notification.data?.url || '/app';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => { for (const w of ws) if ('focus' in w) { w.navigate(url); return w.focus(); } return self.clients.openWindow(url); })); });
`));
  // A donde regresa quien pagó con un link de cobro por chat.
  app.get('/pago-listo', (_req, res) => res.send('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pago recibido</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#121110;color:#f4f0e8;font:18px/1.5 system-ui,sans-serif;text-align:center;padding:24px"><div><div style="font-size:54px">✅</div><h1 style="font-weight:400">¡Gracias! Recibimos tu pago</h1><p style="color:#a9a399">Ya puedes regresar a la conversación de WhatsApp.</p></div></body>'));

  const upload = multer({
    storage: multer.diskStorage({
      destination: mediaDir(),
      filename: (_req, f, cb) => cb(null, `subida-${Date.now()}-${randomToken(6)}${path.extname(f.originalname).toLowerCase() || ''}`),
    }),
    limits: { fileSize: 300 * 1024 * 1024 },
    fileFilter: (_req, f, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'].includes(f.mimetype)),
  });

  // Archivos que manda el agente de WhatsApp: también PDF (nombre al azar: se sirven públicos para WhatsApp).
  const uploadDoc = multer({
    storage: multer.diskStorage({
      destination: mediaDir(),
      filename: (_req, f, cb) => cb(null, `archivo-${Date.now()}-${randomToken(10)}${path.extname(f.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || ''}`),
    }),
    limits: { fileSize: 60 * 1024 * 1024 },
    fileFilter: (_req, f, cb) => cb(null, ['application/pdf', 'image/jpeg', 'image/png', 'video/mp4'].includes(f.mimetype)),
  });

  // ------------------------------------------------------------ avisos de Stripe (pagos)
  app.post('/webhooks/stripe', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    if (!billing.verificarFirma(raw, req.headers['stripe-signature'])) return res.status(400).send('Firma no válida');
    try { await billing.procesarEvento(JSON.parse(raw)); res.json({ received: true }); }
    catch (e) { console.error('[stripe]', e.message); res.status(500).json({ error: 'No se pudo procesar' }); }
  });

  // ------------------------------------------------------------ mensajes directos de Meta (Messenger e Instagram)
  // La app de Kuper manda aquí todos sus mensajes y se reparten al agente de cada marca (src/metaRouter.js).
  app.get('/webhooks/meta', (req, res) => {
    const t = config.metaWebhook.verifyToken;
    if (req.query['hub.mode'] === 'subscribe' && t && String(req.query['hub.verify_token'] || '') === t) { console.log('[meta router] Meta verificó el webhook'); return res.status(200).send(String(req.query['hub.challenge'] || '')); }
    console.error('[meta router] verificación rechazada (token distinto)');
    res.sendStatus(403);
  });
  app.post('/webhooks/meta', express.raw({ type: '*/*', limit: '2mb' }), (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const principal = config.whatsappApp.secret;
    const firmo = metaRouter.secretoQueFirmo(raw, req.get('x-hub-signature-256'), [principal, ...config.metaWebhook.otrosSecretos]);
    if (!firmo) { console.error(`[meta router] firma no válida (¿META_APP_SECRET / META_OTRAS_APPS_SECRETS?) ${raw.length} bytes`); return res.sendStatus(401); }
    res.sendStatus(200); // Meta quiere respuesta rápida; se reenvía en segundo plano
    // Los agentes conocen la clave principal: si lo firmó otra app de Kuper, se vuelve a firmar con la principal.
    const firma = firmo === principal ? req.get('x-hub-signature-256') : metaRouter.firmar(raw, principal);
    metaRouter.reenviar(metaRouter.repartir(raw, firma, { secreto: principal, porDefecto: config.metaWebhook.porDefecto })).catch(() => {});
  });

  // ------------------------------------------------------------ acuses de noche: el panel es el "agente" de ese número
  const conAcuses = (req) => db.listClients().find((x) => x.slug === req.params.slug && x.activo && x.config?.acuses);
  app.get('/acuses/:slug/webhook', (req, res) => {
    const c = conAcuses(req);
    if (c && req.query['hub.mode'] === 'subscribe' && acuses.verifyValido(c, req.query['hub.verify_token'])) return res.type('text/plain').send(String(req.query['hub.challenge'] || ''));
    res.sendStatus(403);
  });
  app.post('/acuses/:slug/webhook', express.raw({ type: '*/*', limit: '2mb' }), (req, res) => {
    const c = conAcuses(req), raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    if (!c || !metaRouter.firmaValida(raw, req.get('x-hub-signature-256'), config.whatsappApp.secret)) return res.sendStatus(401);
    try { acuses.recibir(c, JSON.parse(raw.toString('utf8'))); res.sendStatus(200); } catch (e) { console.error('[acuses]', e.message); res.sendStatus(500); }
  });
  app.post('/acuses/:slug/panel/whatsapp', express.json({ limit: '20kb' }), (req, res) => { // lo llama "Conectar WhatsApp" (src/whatsappSignup.js)
    const c = conAcuses(req), key = (req.headers.authorization || '').replace(/^Bearer\s+/i, ''), want = c && db.clientCredentials(c).api_key;
    if (!want || !key || !safeEqual(key, want)) return res.status(401).json({ error: 'No autorizado' });
    if (!req.body?.verify_token) return res.status(400).json({ error: 'Falta verify_token' });
    acuses.guardarVerify(c, req.body.verify_token); res.json({ ok: true });
  });

  // ------------------------------------------------------------ WhatsApp de los agentes que viven en este servidor (sin dirección pública)
  const agenteLocal = (req) => { const c = db.listClients().find((x) => x.slug === req.params.slug && x.activo), u = c && db.clientCredentials(c).agente_url; return esAgenteLocal(u) ? `${u.replace(/\/$/, '')}/webhook` : null; };
  app.get('/agente-wa/:slug/webhook', async (req, res) => { // Meta verifica: contesta el agente, que tiene su verify token
    const u = agenteLocal(req);
    if (!u) return res.sendStatus(404);
    const q = new URLSearchParams(['hub.mode', 'hub.verify_token', 'hub.challenge'].map((k) => [k, String(req.query[k] || '')]));
    try { const r = await metaRouter.hooks.fetch(`${u}?${q}`, { signal: AbortSignal.timeout(8000) }); if (!r.ok) return res.sendStatus(403); res.type('text/plain').send(await r.text()); }
    catch (e) { console.error(`[agente-wa] ${req.params.slug}: ${e.message}`); res.sendStatus(503); }
  });
  app.post('/agente-wa/:slug/webhook', express.raw({ type: '*/*', limit: '10mb' }), async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(''), firma = req.get('x-hub-signature-256');
    if (!metaRouter.firmaValida(raw, firma, config.whatsappApp.secret)) return res.sendStatus(401);
    const u = agenteLocal(req);
    if (!u) return res.sendStatus(404);
    // Si el agente está reiniciando se le dice a Meta que no llegó y lo vuelve a mandar: no se pierde el mensaje.
    try { const r = await metaRouter.hooks.fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': firma }, body: raw, signal: AbortSignal.timeout(10000) }); res.sendStatus(r.ok ? 200 : 503); }
    catch (e) { console.error(`[agente-wa] ${req.params.slug}: ${e.message}`); res.sendStatus(503); }
  });

  // ------------------------------------------------------------ carritos abandonados de Shopify (firma HMAC de su tienda)
  app.post('/webhooks/carrito/:slug/shopify', express.raw({ type: '*/*', limit: '2mb' }), (req, res) => {
    const c = db.listClients().find((x) => x.slug === req.params.slug);
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    if (!c || !carritos.firmaShopifyValida(c, raw, req.get('x-shopify-hmac-sha256'))) return res.status(401).send('Firma no válida');
    try { carritos.webhookShopify(c, String(req.get('x-shopify-topic') || ''), JSON.parse(raw.toString('utf8'))); res.json({ ok: true }); }
    catch (e) { console.error('[shopify]', e.message); res.status(400).json({ error: 'No se pudo procesar' }); }
  });

  // ------------------------------------------------------------ API para el agente de WhatsApp
  // Autorización: "Authorization: Bearer <llave del cliente>" (se genera en el panel, pestaña Configuración).
  const api = express.Router({ mergeParams: true });
  api.use(seg.limite({ max: 300, clave: (req) => `${req.params.slug}|${seg.ipDe(req)}` })); // 300 por minuto por marca e IP
  api.use('/wa-sync', express.json({ limit: '10mb' })); // historial de chats de WhatsApp (coexistencia): llega en trozos grandes
  api.use(express.json({ limit: '400kb' })); // una llamada de 10 min con su transcripción cabe de sobra
  api.use((req, res, next) => {
    const c = db.listClients().find((x) => x.slug === req.params.slug);
    const key = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const want = c && db.clientCredentials(c).api_key;
    if (!c || !want || !key || !safeEqual(key, want)) return res.status(401).json({ error: 'No autorizado' });
    req.client = c; next();
  });
  // Dos consultas comparten esta dirección: ?dias= son horarios del calendario (agendar llamada); sin ?dias= es qué
  // oficinas hay libres en el Airtable (más abajo). Antes esta ruta se quedaba con las dos y la del Airtable fallaba.
  // Coexistencia: contactos e historial de la app de WhatsApp Business (el agente reenvía los webhooks tal cual).
  api.post('/wa-sync', (req, res) => {
    try { const r = historialWa.procesar(req.client, req.body || {}); console.log(`[wa-sync] ${req.client.nombre} · ${req.body?.field}: ${JSON.stringify(r)}`); res.json({ ok: true, ...r }); }
    catch (e) { console.error(`[wa-sync] ${req.client.nombre}: ${e.message}`); res.status(500).json({ error: e.message }); }
  });
  api.get('/disponibilidad', async (req, res, next) => {
    if (req.query.dias === undefined) return next();
    try { res.json({ horarios: await agenda.availability(req.client, { dias: Math.min(30, Number(req.query.dias) || 7) }) }); }
    catch (e) { res.status(500).json({ error: e.message }); }
  });
  api.post('/citas', async (req, res) => {
    const { inicio, nombre, telefono, motivo } = req.body || {};
    const origen = req.body?.origen === 'llamada' ? 'llamada' : 'whatsapp'; // el agente de llamadas también agenda aquí
    try {
      const cita = await agenda.book(req.client, { inicio, nombre, telefono, motivo });
      if (telefono) db.upsertLead(req.client.id, { nombre, telefono, origen, estado: 'cita', cita_inicio: cita.inicio, cita_evento: cita.id });
      db.logEvent({ clientId: req.client.id, tipo: 'cita_agendada', detalle: `${nombre || telefono || ''} ${cita.inicio}` });
      res.json({ ok: true, cita });
    } catch (e) {
      if (e instanceof agenda.SlotTaken) {
        const alternativas = await agenda.availability(req.client, { dias: 7 }).catch(() => []);
        return res.status(409).json({ error: e.message, alternativas: alternativas.slice(0, 3) });
      }
      res.status(500).json({ error: e.message });
    }
  });
  api.get('/citas', async (req, res) => {
    try { res.json({ citas: await agenda.agentEvents(req.client, { dias: Math.min(90, Number(req.query.dias) || 45) }) }); }
    catch (e) { res.status(500).json({ error: e.message }); }
  });
  api.get('/conocimiento', (req, res) => {
    const k = conoc.actual(req.client.id);
    // Archivos para compartir: con URL pública para que WhatsApp los descargue y los mande.
    const archivos = (Array.isArray(req.client.config.archivos_agente) ? req.client.config.archivos_agente : [])
      .filter((a) => fs.existsSync(a.archivo))
      .map((a) => ({ clave: `archivo-${a.id}`, nombre: a.nombre, cuando: a.cuando, tipo: a.tipo, url: mediaUrl(a.archivo), nombre_archivo: `${a.nombre.replace(/[\\/:*?"<>|]/g, '')}${path.extname(a.archivo)}` }));
    const ia = embudo.horarioIA(req.client); // cuándo contesta la IA (lo elige el cliente en el panel)
    const pausado = req.client.config.agente_pausado === true; // botón "Pausar agente" del panel
    // Disponibilidad leída de su Airtable (si lo conectaron): va al final, con prioridad sobre la lista general.
    const disp = [airtable.bloque(req.client), avisosReserva.bloque(req.client), salas.bloqueAgente(req.client), conoc.bloqueAvisos(req.client), cupones.bloqueAgente(req.client), embudo.bloqueCierre(req.client)].filter(Boolean).join('\n\n');
    if (disp && k) k.texto = `${k.texto}\n\n${disp}`;
    if (disp && !k) return res.set('Cache-Control', 'no-store').json({ version: 0, texto: disp, datos: {}, archivos, ia, pausado, campanas_ajenas: campanas.ajenasParaAgente(req.client) });
    const campanas_ajenas = campanas.ajenasParaAgente(req.client); // el agente les contesta que se equivocaron de número
    res.set('Cache-Control', 'no-store').json(k ? { version: k.version, texto: k.texto, datos: k.datos, actualizado: k.actualizado, archivos, ia, pausado, campanas_ajenas } : { version: 0, texto: '', datos: {}, archivos, ia, pausado, campanas_ajenas });
  });
  // Agente de llamadas: en cada llamada que entra pregunta si contesta la asistente o la pasa al equipo
  // (botón "Pausar llamadas" y horario de la IA del panel).
  api.get('/llamadas/turno', (req, res) => res.set('Cache-Control', 'no-store').json(embudo.turnoLlamadas(req.client)));
  // El agente pregunta en el momento qué oficinas hay libres (sale de su Airtable). ?sede=&personas=&tipo=
  api.get('/disponibilidad', (req, res) => {
    const q = (k) => String(req.query[k] || '').slice(0, 60);
    res.set('Cache-Control', 'no-store').json(airtable.consultar(req.client, { sede: q('sede'), personas: q('personas'), tipo: q('tipo') }));
  });
  // Fotos de una oficina o de una sucursal (de su Airtable) para que el agente las mande por WhatsApp. ?oficina=&sede=
  api.get('/fotos', (req, res) => {
    const q = (k) => String(req.query[k] || '').slice(0, 80);
    res.set('Cache-Control', 'no-store').json(airtable.fotos(req.client, { oficina: q('oficina'), sede: q('sede') }));
  });
  api.post('/mensajes', (req, res) => {
    const { telefono, usuario, origen, rol, texto, autor } = req.body || {};
    try {
      const guardado = db.addLeadMessage(req.client.id, { telefono, usuario, origen: origen || 'whatsapp' }, { rol, texto: /^\[Nota de voz\]/.test(String(texto || '')) ? numerosEnCifras(texto) : texto, autor });
      paises.clasificarTelefono(req.client, telefono); equipo.repartirTelefono(req.client, telefono);
      if (rol === 'lead') {
        equipo.capturar(req.client, telefono, texto); // respuesta a la encuesta (1 a 5)
        // Si le toca contestar a una persona (la conversación es suya, está en espera del equipo o es su horario), se le avisa.
        const dig = String(telefono || '').replace(/\D/g, '').slice(-10);
        const l = dig ? db.getDb().prepare("SELECT * FROM leads WHERE client_id = ? AND telefono LIKE ? ORDER BY updated_at DESC LIMIT 1").get(req.client.id, `%${dig}`) : db.getLead(req.client.id, guardado.id);
        const leToca = l && (l.control === 'humano' || (embudo.horarioIA(req.client).modo === 'fuera_de_horario' && embudo.enHorarioEquipo(req.client)) || (traspasos.ajustes(req.client).activo && traspasos.abierto(req.client.id, l.id)));
        if (leToca && !push.reciente(req.client.id, l.id, 15, 'Nuevo lead%')) push.avisar(req.client, { titulo: `${l.nombre || l.telefono || l.usuario || 'Un cliente'} te escribió`, texto: String(texto || '').slice(0, 140), url: `/app/leads/${l.id}/chat`, lead: l }).catch(() => {});
      }
      res.json({ ok: true });
    }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  api.delete('/citas/:eventId', async (req, res) => {
    try {
      await agenda.cancelEvent(req.client, req.params.eventId);
      db.logEvent({ clientId: req.client.id, tipo: 'cita_cancelada', detalle: req.params.eventId });
      res.json({ ok: true });
    } catch (e) {
      if (e instanceof agenda.SlotTaken) return res.status(403).json({ error: e.message });
      res.status(/Not Found|404/.test(e.message) ? 404 : 500).json({ error: e.message });
    }
  });
  // El agente de llamadas manda aquí cada llamada que termina (resumen, transcripción y datos del cliente).
  api.post('/llamadas', (req, res) => {
    try {
      const r = llamadas.registrar(req.client, req.body || {});
      // Si dejó teléfono o correo, alguien tiene que darle seguimiento: aviso por correo (y se asigna a un asesor por turnos).
      const b = req.body || {};
      if (r.nueva && (b.telefono || b.email)) {
        avisosAgente.recibir(req.client, { titulo: b.cita ? 'Llamada: agendó una cita' : 'Llamada: dejó sus datos para que lo contacten', texto: String(b.resumen || '').slice(0, 1500),
          telefono: b.telefono, nombre: b.nombre, origen: 'llamada', correo: true,
          mensajes: (Array.isArray(b.transcripcion) ? b.transcripcion : []).slice(-8).map((t) => ({ rol: t.rol === 'agente' ? 'agente' : 'lead', texto: t.texto })) })
          .catch((e) => console.error('[aviso llamada]', e.message));
      }
      res.json({ ok: true, nueva: r.nueva, lead_id: r.lead?.id ?? r.llamada.lead_id ?? null });
    }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  // Salas de juntas (agentes de WhatsApp y de llamadas): lista, horarios libres y reservar.
  api.get('/salas', (req, res) => {
    const c = salas.activas(req.client);
    // ?sala=roma → la ficha de esa sala (texto para WhatsApp y fotos), como la tarjeta de su web.
    if (c && req.query.sala) {
      const f = salas.ficha(req.client, req.query.sala);
      return f ? res.set('Cache-Control', 'no-store').json({ activo: true, ...f }) : res.status(404).json({ error: `Esa sala no existe. Sedes: ${c.espacios.map((e) => e.sede).join(', ')}.` });
    }
    res.set('Cache-Control', 'no-store').json({ activo: !!c, salas: (c?.espacios || []).map((e) => ({ id: e.id, sede: e.sede, capacidad: e.capacidad, precio_hora: e.precio_hora })), texto: salas.bloqueAgente(req.client) });
  });
  api.get('/salas/disponibilidad', async (req, res) => {
    if (!salas.activas(req.client)) return res.status(404).json({ error: 'Las salas no están activas.' });
    try {
      const d = await salas.disponibilidad(req.client, { espacio: req.query.sala, horas: req.query.horas, desde: String(req.query.fecha || ''), dias: req.query.fecha ? 3 : 7 });
      const dias = d.dias.slice(0, 3).map((x) => ({ fecha: x.fecha, horarios: x.horarios.slice(0, 6) }));
      const resultado = dias.length
        ? `Horarios libres en ${d.espacio.sede} para ${d.horas} ${d.horas === 1 ? 'hora' : 'horas'} (al reservar usa el valor exacto entre paréntesis): ${dias.flatMap((x) => x.horarios).map((h) => `${salas.fmtCuando(h)} (${h})`).join('; ')}.`
        : `No hay horarios libres en ${d.espacio.sede} para ${d.horas} ${d.horas === 1 ? 'hora' : 'horas'} en esos días. Ofrece otro día u otra sede.`;
      res.set('Cache-Control', 'no-store').json({ resultado, sala: d.espacio.id, horas: d.horas, dias });
    } catch (e) { res.status(/no existe/.test(e.message) ? 404 : 500).json({ error: e.message }); }
  });
  api.post('/salas/reservar', async (req, res) => {
    if (!salas.activas(req.client)) return res.status(404).json({ error: 'Las salas no están activas.' });
    const b = req.body || {};
    try {
      const r = await reservarSala(req.client, { ...b, espacio: b.sala || b.espacio, origen: ['whatsapp', 'llamada'].includes(b.origen) ? b.origen : 'whatsapp' });
      res.json({ ok: true, resultado: `Listo: la sala de ${r.espacio.sede} quedó apartada el ${salas.fmtCuando(r.inicio)} por ${r.horas} ${r.horas === 1 ? 'hora' : 'horas'}${r.total ? `, total ${r.total} pesos IVA incluido` : ''}. ${salas.cfgSalas(req.client).nota_pago}`, reserva: { id: r.id, inicio: r.inicio, fin: r.fin, sala: r.espacio.id, total: r.total } });
    } catch (e) {
      if (e instanceof salas.Ocupado) return res.status(409).json({ error: e.message });
      res.status(/no existe|Falta|no válida/.test(e.message) ? 400 : 500).json({ error: e.message });
    }
  });
  // Grabación de una llamada ya registrada (audio crudo; Content-Type audio/wav, audio/mpeg…).
  api.post('/llamadas/:callId/grabacion', express.raw({ type: () => true, limit: '81mb' }), (req, res) => {
    try { res.json({ ok: true, ...llamadas.guardarGrabacion(req.client, req.params.callId, { mime: req.get('content-type'), buf: req.body }) }); }
    catch (e) { res.status(/no encontrada/.test(e.message) ? 404 : 400).json({ error: e.message }); }
  });
  // Agente de ventas: siguiente empresa a llamar (respeta horario, intentos y REPEP) y resultado de cada llamada.
  api.get('/prospectos/siguiente', (req, res) => res.set('Cache-Control', 'no-store').json(prospeccion.siguiente(req.client)));
  api.post('/prospectos/:pid/resultado', (req, res) => {
    try { res.json({ ok: true, prospecto: prospeccion.resultado(req.client, Number(req.params.pid), req.body || {}) }); }
    catch (e) { res.status(/no encontrado/.test(e.message) ? 404 : 400).json({ error: e.message }); }
  });
  // El agente de WhatsApp avisa que alguien necesita a una persona: se marca en el lead y se manda por correo.
  // Documentos que el contacto mandó por WhatsApp: el agente manda el archivo tal cual (cuerpo binario) con
  // X-Telefono, X-Nombre y X-Caption (codificados con encodeURIComponent) y Content-Type del archivo.
  // Carrito de cualquier tienda en línea (WooCommerce, Tiendanube, propia): { id, telefono, nombre, email, total, url, productos, estado: 'abierto'|'pagado' }
  api.post('/carritos', (req, res) => {
    const b = req.body || {};
    try {
      if (b.estado === 'pagado' && !b.url && !b.total) return res.json({ ok: true, carrito: carritos.pedido(req.client, { carrito_id: b.id, telefono: b.telefono }) });
      res.json({ ok: true, carrito: carritos.registrar(req.client, { ...b, origen: 'api', pagado: b.estado === 'pagado' }) });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
  api.post('/documentos', express.raw({ type: () => true, limit: '26mb' }), async (req, res) => {
    try {
      const h = (k) => { try { return decodeURIComponent(String(req.get(k) || '')); } catch { return ''; } };
      res.json({ ok: true, ...(await docs.guardar(req.client, { telefono: h('x-telefono'), nombre: h('x-nombre'), caption: h('x-caption'), mime: req.get('content-type'), buf: req.body })) });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
  // Pedidos por chat: el agente busca en el catálogo, arma el carrito del contacto y confirma el pedido.
  //   GET  /catalogo?q=&categoria=        productos disponibles (y categorías)
  //   GET  /carrito?telefono=             carrito actual con total y sugerencias de complementos
  //   POST /carrito { telefono, accion: agregar|quitar|vaciar, producto: id o nombre, cantidad, nota }
  //   POST /pedidos { telefono, nombre, entrega: domicilio|recoger, direccion, notas }  → pedido + link de pago
  //   GET  /pedidos?telefono=             sus pedidos recientes y su estado
  api.get('/catalogo', (req, res) => {
    const q = (k) => String(req.query[k] || '').slice(0, 80);
    res.set('Cache-Control', 'no-store').json({ activo: pedidos.ajustes(req.client).activo, productos: pedidos.buscar(req.client, { q: q('q'), categoria: q('categoria'), limite: Number(req.query.limite) || 12 }), categorias: pedidos.categorias(req.client.id) });
  });
  api.get('/carrito', (req, res) => {
    try { res.set('Cache-Control', 'no-store').json(pedidos.verCarrito(req.client, req.query.telefono)); } catch (e) { res.status(400).json({ error: e.message }); }
  });
  api.post('/carrito', (req, res) => {
    try { res.json(pedidos.carrito(req.client, req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); }
  });
  api.post('/pedidos', async (req, res) => {
    try { const r = await pedidos.confirmar(req.client, req.body || {}); res.json({ ok: true, numero: r.pedido.numero, total: r.pedido.total, envio: r.pedido.envio, estado: r.pedido.estado, pago_url: r.pago_url, error_pago: r.error_pago }); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  api.get('/pedidos', (req, res) => {
    res.set('Cache-Control', 'no-store').json({ pedidos: pedidos.deContacto(req.client, req.query.telefono).map((p) => ({ numero: p.numero, fecha: p.created_at, total: p.total, estado: pedidos.ESTADOS[p.estado], entrega: p.entrega, pago_url: p.estado === 'nuevo' ? p.pago_url : null })) });
  });
  // Link de pago (lo pide el agente con crear_link_pago): Mercado Pago o Stripe con la cuenta de la marca.
  api.post('/cobros/link', async (req, res) => {
    try { res.json({ ok: true, ...(await cobros.crearLink(req.client, { ...(req.body || {}), autor: 'IA' })) }); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  // Plantilla aprobada de WhatsApp a un número (p. ej. el agente de llamadas cuando nadie tomó la llamada transferida).
  // { telefono, plantilla, idioma?, parametros?: [], texto?: 'cómo se lee, para el historial' }
  api.post('/plantilla', async (req, res) => {
    const b = req.body || {};
    const tel = String(b.telefono || '').replace(/\D/g, '');
    const plantilla = String(b.plantilla || '').trim();
    if (tel.length < 10 || !/^[a-z0-9_]+$/.test(plantilla)) return res.status(400).json({ error: 'Falta el teléfono o el nombre de la plantilla.' });
    try {
      let lead = null;
      try { lead = db.upsertLead(req.client.id, { telefono: tel, nombre: b.nombre || undefined, origen: b.origen || 'llamada' }); } catch { /* sin lead */ }
      await difusion.enviarPlantilla(req.client, { telefono: tel.length === 10 ? `52${tel}` : tel, plantilla, idioma: String(b.idioma || 'es_MX').slice(0, 10),
        vals: (Array.isArray(b.parametros) ? b.parametros : []).map((x) => String(x).slice(0, 60)).slice(0, 10), texto: String(b.texto || '').slice(0, 1000), leadId: lead?.id, autor: String(b.autor || 'Agente de llamadas').slice(0, 80) });
      db.logEvent({ clientId: req.client.id, tipo: 'plantilla_api', detalle: `${plantilla} → ${tel}` });
      res.json({ ok: true });
    } catch (e) { res.status(502).json({ error: e.message }); }
  });
  // Cupón para una persona (lo pide el agente con generar_cupon).
  api.post('/cupones', (req, res) => {
    try { res.json({ ok: true, ...cupones.generar(req.client, req.body || {}) }); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  api.post('/documentos/tipo', (req, res) => {
    try { res.json({ ok: true, ...docs.registrarTipo(req.client, req.body || {}) }); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  // Correo de confirmación a quien se registró por teléfono (agente de llamadas con "registro").
  api.post('/confirmacion', async (req, res) => {
    try { res.json(await confirmacion.enviar(req.client, req.body || {})); }
    catch (e) { if (!e.status) console.error('[confirmacion]', e.message); res.status(e.status || 502).json({ error: e.message }); }
  });
  api.post('/avisos', async (req, res) => {
    try { res.json(await avisosAgente.recibir(req.client, req.body || {}, { delAgente: true })); }
    catch (e) { console.error('[avisos agente]', e.message); res.status(500).json({ error: e.message }); }
  });
  api.post('/leads', (req, res) => {
    try {
      let lead = db.upsertLead(req.client.id, { ...req.body, origen: req.body?.origen || 'whatsapp' });
      const esNuevo = Date.now() - new Date(`${String(lead.created_at).replace(' ', 'T')}Z`) < 15000;
      lead = embudo.datosDelAgente(req.client, lead, req.body || {});
      lead = embudo.controlPorEtapa(req.client, lead); // si su etapa es "solo equipo", la IA no le contesta
      lead = paises.clasificar(req.client, lead); // etiqueta de país por la lada y asesor de ese país
      lead = equipo.repartir(req.client, lead); // si aún no tiene asesor, según el reparto de la marca
      if (esNuevo) push.avisar(req.client, { titulo: `Nuevo lead: ${lead.nombre || lead.telefono || lead.usuario || 'sin nombre'}`, texto: String(req.body?.nota || '').slice(0, 140), url: `/app/leads/${lead.id}/chat`, lead }).catch(() => {});
      campanas.completarCampana(req.client, lead); // nombre de la campaña de Meta, en segundo plano
      lead = campanas.aplicarAjena(req.client, lead); // anuncio de otra empresa: fuera de reportes
      res.json({ ok: true, lead });
    }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  app.use('/api/:slug', api);

  // ------------------------------------------------------------ facturación (Factura.com)
  async function enviarArchivoFactura(res, fac, tipo) {
    if (!['pdf', 'xml'].includes(tipo)) throw new Error('Archivo no válido');
    if (!fac || fac.status !== 'emitida') throw new Error('Factura no encontrada');
    const buf = await facturacion.archivo(fac, tipo);
    res.set({ 'Content-Type': tipo === 'xml' ? 'application/xml' : 'application/pdf', 'Content-Disposition': `attachment; filename="factura-${fac.serie || ''}${fac.folio || fac.id}.${tipo}"` }).send(buf);
  }
  /** Vuelve a intentar las facturas pendientes o con error de un cliente (o de todos). */
  async function reintentarFacturas(clientId = null) {
    const pend = facturacion.listar({ clientId, limit: 200 }).filter((f) => ['pendiente', 'error'].includes(f.status));
    for (const f of pend) {
      const c = db.getClient(f.client_id);
      const inv = await billing.stripe('GET', `/invoices/${f.stripe_invoice}`).catch(() => null);
      if (c && inv) await facturacion.facturarCobro(c, inv, { forzar: true });
    }
    return pend.length;
  }

  // Descarga de leads en CSV (abre en Excel); respeta el filtro de campaña.
  function enviarCsv(req, res) {
    const sel = String(req.query.campana || '');
    const leads = db.listLeads(req.client.id, { limit: 100000 }).filter((l) => !sel || campanas.etiquetaCampana(l) === sel);
    const nombre = `leads-${req.client.slug}-${new Date().toISOString().slice(0, 10)}.csv`;
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nombre}"`, 'Cache-Control': 'no-store' })
      .send(campanas.leadsCsv(leads, { estados: db.LEAD_ESTADOS }));
  }

  // ------------------------------------------------------------ blog: lo que leen los sitios PHP (público, solo lo publicado)
  const blogJson = (res, data) => {
    if (!data) return res.status(404).json({ error: 'No encontrado' });
    res.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60' }).json(data);
  };
  app.get('/blog/:sitio/articulos.json', (req, res) => blogJson(res, blog.apiLista(req.params.sitio, { pagina: req.query.pagina, porPagina: req.query.por_pagina, categoria: String(req.query.categoria || '') })));
  app.get('/blog/:sitio/articulo/:slug.json', (req, res) => blogJson(res, blog.apiArticulo(req.params.sitio, req.params.slug)));
  app.get('/blog/:sitio/sitemap.json', (req, res) => blogJson(res, blog.apiSitemap(req.params.sitio)));

  // ------------------------------------------------------------ sesión admin
  const COOKIE = 'sa_admin';
  const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((x) => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  // Sesión: "admin:<vence>" (contraseña maestra ADMIN_PASSWORD) o "u:<id>:<vence>:<huella>" (usuario).
  // La huella cambia al cambiar la contraseña, así se cierran las sesiones abiertas.
  const huella = (u) => u.password_hash.slice(-12);
  const session = (req) => {
    const v = unsign(cookies(req)[COOKIE]);
    if (!v) return null;
    const [tipo, a, b2, c] = v.split(':');
    if (tipo === 'admin') return Number(a) > Date.now() ? { admin: true, user: null } : null;
    if (tipo !== 'u' || Number(b2) <= Date.now()) return null;
    const u = db.getUser(Number(a));
    if (!u || !u.activo || huella(u) !== c) return null;
    return { admin: u.rol === 'admin', user: u };
  };
  const isAdmin = (req) => !!session(req)?.admin;
  const requireAdmin = (req, res, next) => {
    const s = session(req);
    if (s?.admin) { req.sesion = s; return next(); }
    res.redirect(s?.user ? '/app' : '/entrar');
  };
  // Páginas públicas: TikTok/Meta revisan que la app se presente a sus usuarios (negocios) con privacidad y términos.
  app.get('/', (req, res) => { const s = session(req); if (s?.admin) return res.redirect('/admin'); if (s?.user) return res.redirect('/app'); res.send(inicioPage()); });
  app.get(['/privacidad', '/privacy'], (_req, res) => res.send(privacidadPage()));
  app.get(['/terminos', '/terms'], (_req, res) => res.send(terminosPage()));
  // Regreso de TikTok. Fuera del router de admin para que también funcione cuando el cliente conecta su propia cuenta.
  // El "state" va firmado: tiktok:<cliente>:<vence>[:app]
  app.get('/admin/tiktok/callback', async (req, res) => {
    const st = unsign(String(req.query.state || ''));
    const [, cid, exp, origen] = st ? st.split(':') : [];
    const client = cid && Number(exp) > Date.now() ? db.getClient(Number(cid)) : null;
    if (!client) return res.status(400).send('El enlace de TikTok venció o no es válido. Vuelve a dar "Conectar TikTok".');
    const s = session(req);
    const esApp = origen === 'app';
    if (!s?.admin && !(esApp && db.marcasDeUsuario(s?.user).some((m) => m.id === client.id))) return res.redirect('/entrar');
    const volver = esApp ? '/app/cuenta' : `/admin/clientes/${client.id}`;
    if (req.query.error) return res.redirect(`${volver}?error=${encodeURIComponent(`TikTok: ${req.query.error_description || req.query.error}`)}`);
    try {
      const tk = await exchangeTikTokCode(String(req.query.code || ''));
      db.updateClient(client.id, { credentials: { ...db.clientCredentials(client), tiktok: tk } });
      db.logEvent({ clientId: client.id, tipo: 'tiktok_conectado', detalle: `open_id ${tk.open_id}${esApp ? ' (desde la cuenta del cliente)' : ''}` });
      res.redirect(esApp ? '/app/cuenta?ok=' + encodeURIComponent('TikTok conectado.') : volver);
    } catch (e) {
      res.redirect(`${volver}?error=${encodeURIComponent(e.message)}`);
    }
  });
  const setSession = (res, value) => {
    const secure = config.publicBaseUrl.startsWith('https') ? '; Secure' : '';
    res.append('Set-Cookie', `${COOKIE}=${encodeURIComponent(sign(value))}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200${secure}`);
  };
  // Freno a intentos de contraseña: 8 fallos por IP cada 15 min.
  const fallos = new Map();
  const ipDe = seg.ipDe;
  const bloqueado = (ip) => (fallos.get(ip) || []).filter((t) => Date.now() - t < 15 * 60_000).length >= 8;
  const fallo = (ip) => fallos.set(ip, [...(fallos.get(ip) || []).filter((t) => Date.now() - t < 15 * 60_000), Date.now()]);

  app.get(['/entrar', '/admin/entrar'], (req, res) => {
    const s = session(req);
    if (s) return res.redirect(s.admin ? '/admin' : '/app');
    res.send(V.loginPage());
  });
  app.post(['/entrar', '/admin/entrar'], (req, res) => {
    const ip = ipDe(req), email = String(req.body.email || '').trim(), pw = String(req.body.password || '');
    if (bloqueado(ip)) return res.status(429).send(V.loginPage('Demasiados intentos. Espera 15 minutos.', email));
    if (!email || email.toLowerCase() === 'admin') { // contraseña maestra (la del .env)
      if (config.adminPassword && process.env.ADMIN_MASTER_LOGIN !== '0' && safeEqual(pw, config.adminPassword)) {
        setSession(res, `admin:${Date.now() + 12 * 3600_000}`); seg.auditar(req, 'entrada', 'contraseña maestra'); return res.redirect('/admin');
      }
      fallo(ip); seg.auditar(req, 'entrada_fallida', 'contraseña maestra'); return res.status(401).send(V.loginPage('Correo o contraseña incorrectos', email));
    }
    const u = db.getUserByEmail(email);
    if (!u || !u.activo || !verifyPassword(pw, u.password_hash)) { fallo(ip); seg.auditar(req, 'entrada_fallida', email.slice(0, 80)); return res.status(401).send(V.loginPage('Correo o contraseña incorrectos', email)); }
    if (u.totp_enc) { // segundo paso: código de la app de autenticación
      const secure = config.publicBaseUrl.startsWith('https') ? '; Secure' : '';
      res.setHeader('Set-Cookie', `sa_2fa=${encodeURIComponent(sign(`2fa:${u.id}:${Date.now() + 5 * 60_000}`))}; HttpOnly; SameSite=Lax; Path=/entrar; Max-Age=300${secure}`);
      return res.send(V.codigoPage());
    }
    entrar(req, res, u);
  });
  const entrar = (req, res, u) => {
    db.touchLogin(u.id);
    setSession(res, `u:${u.id}:${Date.now() + 12 * 3600_000}:${huella(u)}`);
    seg.auditar(req, 'entrada', u.rol, u);
    res.redirect(u.rol === 'admin' ? '/admin' : '/app');
  };
  app.post('/entrar/codigo', (req, res) => {
    const ip = ipDe(req);
    if (bloqueado(ip)) return res.status(429).send(V.loginPage('Demasiados intentos. Espera 15 minutos.'));
    const v = unsign(cookies(req).sa_2fa || ''), [tipo, id, exp] = String(v || '').split(':');
    const u = tipo === '2fa' && Number(exp) > Date.now() ? db.getUser(Number(id)) : null;
    if (!u || !u.activo || !u.totp_enc) return res.status(401).send(V.loginPage('El código expiró. Vuelve a entrar.'));
    if (!seg.verificarTotp(decrypt(u.totp_enc).s, req.body.codigo)) { fallo(ip); seg.auditar(req, 'codigo_fallido', '', u); return res.status(401).send(V.codigoPage('Código incorrecto. Revisa tu app y vuelve a intentar.')); }
    res.append('Set-Cookie', 'sa_2fa=; Path=/entrar; Max-Age=0');
    entrar(req, res, u);
  });
  app.get(['/salir', '/admin/salir'], (_req, res) => {
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0`);
    res.redirect('/entrar');
  });

  // ------------------------------------------------------------ vista del cliente (/app)
  // Un cliente solo ve su marca. Un administrador puede verla igual con /app?c=<id>.
  const appR = express.Router();
  appR.use((req, res, next) => {
    const s = session(req);
    if (!s) return res.redirect('/entrar');
    req.sesion = s;
    if (req.path.startsWith('/cuenta')) return next();
    let cid = s.user?.rol === 'cliente' ? s.user.client_id : null;
    // Acceso de grupo: un mismo usuario ve varias marcas y cambia entre ellas (/app?marca=<id>).
    const marcas = s.user?.rol === 'cliente' ? db.marcasDeUsuario(s.user) : [];
    if (marcas.length > 1) {
      const permitida = (n) => marcas.some((m) => m.id === n);
      const pedida = Number(req.query.marca);
      if (permitida(pedida)) { cid = pedida; res.setHeader('Set-Cookie', `sa_marca=${pedida}; HttpOnly; SameSite=Lax; Path=/app`); }
      else if (permitida(Number(cookies(req).sa_marca))) cid = Number(cookies(req).sa_marca);
    }
    if (s.admin) {
      if (req.query.c) res.setHeader('Set-Cookie', `sa_ver=${Number(req.query.c)}; HttpOnly; SameSite=Lax; Path=/app`);
      cid = Number(req.query.c || cookies(req).sa_ver) || null;
      if (!cid) return res.redirect('/admin');
    }
    req.client = cid && db.getClient(cid);
    if (!req.client) return res.status(404).send('Marca no encontrada');
    if (marcas.length > 1) req.client._marcas = marcas; // la barra lateral muestra "Cambiar de marca"
    // Usuario de caja: solo la pantalla de canje de cupones (y su cuenta).
    if (s.user?.permiso === 'caja') {
      req.client._caja = true;
      if (!/^\/(cupones(\/canjear)?|cuenta.*|marcas)?$/.test(req.path) || req.path === '/') return res.redirect('/app/cupones');
    }
    if (req.path === '/marcas') return res.send(V.marcasPage(req.client, marcas));
    res.setHeader('X-Robots-Tag', 'noindex');
    next();
  });
  const appPosts = (c) => db.listPosts({ clientId: c.id, limit: 400 }).filter((p) => !['rechazado', 'error_generacion'].includes(p.status));
  // Cada sección solo existe si el cliente la contrató.
  const servicio = (srv) => (req, res, next) => (plan.tiene(req.client, srv) ? next() : res.redirect('/app'));
  appR.use(['/posts', '/extra', '/temas'], servicio('redes'));
  appR.use('/leads', servicio('chat'));
  appR.use('/citas', servicio('agenda'));
  appR.get('/llamadas', servicio('llamadas'), (req, res) => res.send(V.appLlamadasPage(req.client, llamadas.listar(req.client.id), llamadas.delMes(req.client.id, metricas.mesActual()))));
  appR.get('/videollamadas', servicio('videollamadas'), (req, res) => res.send(V.appProximamentePage(req.client, 'videollamadas')));
  const cuota = (c) => ({ semana: plan.postsDeLaSemana(c.id), costo: plan.costoExtra(c), extras: plan.extrasDelMes(c.id).length });
  const redExtra = (c, red) => db.PLATFORMS.includes(red) && c.config[red]?.activo && red !== 'tiktok' && !c.config[red]?.reusar_instagram;
  appR.get('/extra', (req, res) => {
    const red = String(req.query.red || '');
    if (!redExtra(req.client, red)) return res.redirect('/app/posts');
    res.send(V.appExtraPage(req.client, { red, costo: plan.costoExtra(req.client), tarjeta: db.getBilling(req.client.id).tarjeta, tema: String(req.query.tema || '').slice(0, 400) }));
  });
  // Ideas de temas: a la lista de espera (gratis, entra en su plan) o directo a una publicación extra.
  appR.post('/temas', (req, res) => {
    const tema = String(req.body.tema || '').trim().slice(0, 400);
    if (req.body.accion === 'extra') {
      const red = db.PLATFORMS.find((p) => redExtra(req.client, p));
      return res.redirect(red ? `/app/extra?red=${red}&tema=${encodeURIComponent(tema)}` : '/app/posts');
    }
    try { pipe.agregarTema(req.client.id, tema); res.redirect(303, '/app/posts?ok=tema'); }
    catch (e) { res.redirect(303, `/app/posts?error=${encodeURIComponent(e.message)}`); }
  });
  appR.post('/temas/:i/quitar', (req, res) => { pipe.quitarTema(req.client.id, Number(req.params.i)); res.redirect(303, '/app/posts'); });
  const extrasEnCurso = new Set();
  appR.post('/extra', async (req, res) => {
    const c = req.client, red = String(req.body.red || '');
    if (!redExtra(c, red)) return res.redirect('/app/posts');
    if (extrasEnCurso.has(c.id)) return res.redirect('/app/posts');
    extrasEnCurso.add(c.id);
    try {
      const costo = plan.costoExtra(c), tarjeta = db.getBilling(c.id).tarjeta;
      const tema = String(req.body.tema || '').trim().slice(0, 400);
      const vista = (error) => V.appExtraPage(c, { red, costo, tarjeta, error, tema });
      if (Number(req.body.monto) !== costo.monto) return res.status(409).send(vista('El precio cambió desde que abriste esta página. Revísalo y confirma de nuevo.'));
      let estado = 'gratis', factura = null;
      if (costo.monto > 0 && costo.modo === 'externo') estado = 'por_cobrar'; // lo cobra Kuper por fuera
      else if (costo.monto > 0) {
        if (!billing.stripeOn() || !tarjeta) return res.status(402).send(vista('Primero domicilia tu tarjeta en Pagos.'));
        const r = await billing.cobrarExtra(c, { monto: costo.monto, concepto: `Publicación extra en ${red}`, idem: `extra-${c.id}-${plan.extrasDelMes(c.id).length}-${red}` });
        if (!r.ok) return res.status(402).send(vista(r.url ? `Tu banco pidió confirmar el pago. Ábrelo aquí: ${r.url}` : `No se pudo cobrar: ${r.error}`));
        estado = 'pagado'; factura = r.factura;
      }
      plan.registrarExtra(c.id, { plataforma: red, monto: costo.monto, estado, factura });
      db.logEvent({ clientId: c.id, tipo: 'post_extra', detalle: `${red} · ${costo.monto ? plan.mxn(costo.monto) : 'gratis'}${tema ? ` · ${tema}` : ''}` });
      pipe.enqueue(`extra-${c.id}-${red}-${Date.now()}`, () => pipe.generateForPlatform(c.id, red, { force: true, tema }).catch(() => {}));
      res.redirect('/app/posts?ok=extra');
    } catch (e) {
      console.error('[extra]', e.message);
      res.status(500).send(V.appExtraPage(c, { red, costo: plan.costoExtra(c), tarjeta: db.getBilling(c.id).tarjeta, error: 'No pudimos procesarlo. Intenta de nuevo en unos minutos.' }));
    } finally { extrasEnCurso.delete(c.id); }
  });
  appR.get('/pagos', async (req, res) => {
    let r = { ...db.getBilling(req.client.id), facturas: [] }, error = '';
    try { r = await billing.resumen(req.client); } catch (e) { console.error('[pagos]', e.message); error = 'No pudimos consultar tus pagos en este momento.'; }
    res.send(V.appPagosPage(req.client, r, { error, ok: req.query.ok ? 'Listo, tu tarjeta quedó domiciliada.' : req.query.fiscal ? 'Listo, guardamos tus datos para la factura.' : '', stripeOn: billing.stripeOn(), facturas: facturacion.porStripe(req.client.id) }));
  });
  // PDF o XML de la factura de un cobro (solo los del propio cliente).
  appR.get('/pagos/factura/:inv/:tipo', async (req, res) => {
    const fac = facturacion.porStripe(req.client.id)[req.params.inv];
    try { await enviarArchivoFactura(res, fac, req.params.tipo); } catch (e) { res.status(404).send(e.message); }
  });
  appR.post('/pagos/domiciliar', async (req, res) => {
    try { res.redirect(303, await billing.checkoutUrl(req.client, { email: req.sesion.user?.email })); }
    catch (e) { console.error('[pagos]', e.message); res.status(500).send(V.appPagosPage(req.client, { ...db.getBilling(req.client.id), facturas: [] }, { error: 'No pudimos abrir la página de pago. Intenta de nuevo.', stripeOn: billing.stripeOn() })); }
  });
  appR.post('/pagos/fiscal', async (req, res) => {
    try {
      const fiscal = plan.parseFiscal(req.body || {});
      db.updateClient(req.client.id, { config: { ...req.client.config, fiscal } });
      seg.auditar(req, 'datos_fiscales', fiscal.rfc);
      await billing.actualizarFiscal(req.client, fiscal);
      reintentarFacturas(req.client.id).catch(() => {}); // si había cobros esperando sus datos, ya se facturan
      res.redirect(303, '/app/pagos?fiscal=1#factura');
    } catch (e) {
      res.status(400).send(V.appPagosPage(req.client, { ...db.getBilling(req.client.id), facturas: [] }, { fiscalError: e.message, stripeOn: billing.stripeOn() }));
    }
  });
  appR.post('/pagos/portal', async (req, res) => {
    try { res.redirect(303, await billing.portalUrl(req.client)); }
    catch (e) { console.error('[pagos]', e.message); res.status(500).send(V.appPagosPage(req.client, { ...db.getBilling(req.client.id), facturas: [] }, { error: e.message, stripeOn: billing.stripeOn() })); }
  });
  appR.get('/', async (req, res) => res.send(V.appHomePage(req.client, await pulse(db.listClients(), { clientId: req.client.id }), db.getBilling(req.client.id))));
  appR.get('/pulso.json', async (req, res) => {
    const p = await pulse(db.listClients(), { clientId: req.client.id, conCitas: false });
    res.json({ ...p, feedHtml: feedHtml(p.feed) });
  });
  appR.get('/posts', async (req, res) => res.send(V.appPostsPage(req.client, await withTikTokInfo(req.client, appPosts(req.client)), String(req.query.t || ''), db.contarLeads(req.client.id),
    cuota(req.client), req.query.ok === 'extra' ? 'Listo, el agente ya está creando tu publicación extra. En unos minutos aparece en "Por revisar".'
      : req.query.ok === 'tema' ? 'Listo, tu idea quedó en la lista: la usamos en tu próxima publicación.' : String(req.query.error || '').slice(0, 200))));
  appR.param('pid', (req, res, next, id) => {
    req.post = db.getPost(Number(id));
    return req.post && req.post.client_id === req.client.id ? next() : res.status(404).send('Post no encontrado');
  });
  postActions(appR, (req) => `/app/posts#post-${req.post.id}`);
  // "No es nuestra": un anuncio de otra empresa que manda gente a este WhatsApp (marca y admin).
  const rutasAjenas = (router, prefix, urlLeads) => {
    const ir = (req, res, txt) => { const u = urlLeads(req); res.redirect(`${u}${u.includes('?') ? '&' : '?'}aviso=${encodeURIComponent(txt)}`); };
    router.post(`${prefix}/campana-ajena`, (req, res) => {
      try {
        const r = campanas.marcarAjena(req.client, req.body.campana, { mensaje: req.body.mensaje, autor: req.sesion?.user?.nombre || 'Kuper' });
        seg.auditar(req, 'campana_ajena', `${req.client.nombre}: ${req.body.campana}`);
        ir(req, res, `Listo: ${r.leads} leads fuera de los reportes. Si llega alguien más de ese anuncio, el agente le contesta que se equivocó de número.`);
      } catch (e) { ir(req, res, e.message); }
    });
    router.post(`${prefix}/campana-ajena/quitar`, (req, res) => ir(req, res, `Listo: ${campanas.quitarAjena(req.client, String(req.body.campana || ''))} leads de vuelta en los reportes.`));
  };
  appR.use('/campana-ajena', servicio('chat'));
  rutasAjenas(appR, '', () => '/app/leads');
  appR.get('/leads', (req, res) => {
    const q = (k, n = 80) => String(req.query[k] || '').slice(0, n);
    const filtros = { estado: q('ver', 20), est: q('est', 20), desde: q('desde', 10), hasta: q('hasta', 10), etapa: q('etapa', 120), t: q('t'), yo: req.sesion?.user?.id || null };
    res.send(V.appLeadsPage(req.client, db.listLeads(req.client.id, { ajenas: req.query.ajenas === '1', limit: 1000 }), db.leadMessageCounts(req.client.id), appPosts(req.client), String(req.query.campana || ''),
      { verAjenas: req.query.ajenas === '1', aviso: String(req.query.aviso || '').slice(0, 200), filtros, ultimos: db.ultimosMensajes(req.client.id), enChats: filtros.t ? db.buscarEnChats(req.client.id, filtros.t) : null }));
  });
  appR.get('/leads.csv', servicio('chat'), (req, res) => enviarCsv(req, res));
  appR.post('/leads/:leadId', (req, res) => { db.setLeadEstado(req.client.id, Number(req.params.leadId), String(req.body.estado)); res.redirect('/app/leads'); });
  chatRoutes(appR, () => '/app', { app: true, prefix: '' });
  appR.use(['/embudo', '/analitica'], servicio('chat'));
  embudoRoutes(appR, () => '/app', { app: true });
  appR.use('/agente', servicio('chat'));
  conocimientoRoutes(appR, () => '/app', { app: true });
  appR.use('/comentarios', servicio('comentarios'));
  comentariosRoutes(appR, () => '/app', { app: true });
  appR.use('/difusion', servicio('chat'));
  appR.use('/cupones', servicio('chat'));
  appR.use('/cobros', servicio('chat'));
  appR.use('/correo', servicio('chat'));
  appR.use('/anuncios', servicio('chat'));
  appR.use('/carritos', servicio('chat'));
  appR.use('/pedidos', servicio('chat'));
  // Chat de ayuda de Kuper (burbuja "¿Dudas?" en todo el panel).
  appR.post('/ayuda', express.json({ limit: '40kb' }), async (req, res) => {
    try { res.json(await ayuda.preguntar(req.client, req.sesion?.user, req.body?.pregunta, req.body?.historial)); }
    catch (e) { res.status(/Escribe|muchas preguntas/.test(e.message) ? 400 : 502).json({ error: /Escribe|muchas preguntas/.test(e.message) ? e.message : 'No pude contestar en este momento.' }); }
  });
  appR.use('/equipo', servicio('chat'));
  appR.use('/asistente', servicio('chat'));
  asistenteRoutes(appR, () => '/app', { app: true });
  equipoRoutes(appR, () => '/app', { app: true });
  cobrosRoutes(appR, () => '/app', { app: true });
  correoRoutes(appR, () => '/app', { app: true });
  anunciosRoutes(appR, () => '/app', { app: true });
  carritosRoutes(appR, () => '/app', { app: true });
  pedidosRoutes(appR, () => '/app', { app: true });
  cuponesRoutes(appR, () => '/app', { app: true });
  difusionRoutes(appR, () => '/app', { app: true });
  appR.get('/citas', async (req, res) => {
    const cfg = agenda.agendaCfg(req.client), view = { agendaCfg: cfg, todo: req.query.todo === '1' };
    try { view.citas = cfg.calendar_id ? agenda.groupRecurring(await agenda.upcomingEvents(cfg.calendar_id)) : null; } catch { view.citasError = 'No pudimos leer la agenda en este momento.'; }
    res.send(V.appCitasPage(req.client, view, appPosts(req.client), db.contarLeads(req.client.id)));
  });
  appR.get('/reporte', (req, res) => {
    const mes = /^\d{4}-\d{2}$/.test(req.query.mes || '') ? req.query.mes : metricas.mesActual();
    res.send(reportePage(req.client, metricas.resumenMes(req.client, mes), { base: '/app/reporte?', meses: metricas.ultimosMeses(), side: V.appSide('reporte', req.client) }));
  });
  // Panel abierto en el navegador: la campana pregunta cada 10 segundos si hay avisos nuevos.
  appR.get('/avisos/nuevos', (req, res) => {
    const desde = /^\d{1,15}$/.test(String(req.query.desde ?? '')) ? Number(req.query.desde) : null;
    res.set('Cache-Control', 'no-store').json(push.nuevos(req.client.id, req.sesion.user?.rol === 'cliente' ? req.sesion.user.id : null, desde));
  });
  // Avisos al celular: cada persona activa las notificaciones en su dispositivo.
  appR.get('/push/llave', (req, res) => res.json({ llave: push.vapid().publicKey }));
  appR.post('/push/suscribir', express.json({ limit: '8kb' }), (req, res) => {
    if (!req.sesion.user) return res.status(400).json({ error: 'Entra con tu usuario para recibir avisos.' });
    try { push.suscribir(req.sesion.user, req.client?.id, req.body); res.json({ ok: true }); } catch (e) { res.status(400).json({ error: e.message }); }
  });
  appR.post('/push/quitar', express.json({ limit: '8kb' }), (req, res) => { if (req.sesion.user) push.quitar(req.sesion.user, req.body?.endpoint); res.json({ ok: true }); });
  appR.get('/cuenta', (req, res) => {
    if (!req.sesion.user) return res.send(V.cuentaMaestraPage());
    res.send(V.cuentaPage(req.sesion.user, { client: req.sesion.user.client_id ? db.getClient(req.sesion.user.client_id) : null, ok: String(req.query.ok || '').slice(0, 200), error: String(req.query.error || '').slice(0, 300) }));
  });
  // TikTok: el propio cliente conecta su cuenta (Login Kit) y puede desconectarla cuando quiera.
  const clienteDeCuenta = (req) => (req.sesion.user?.client_id ? db.getClient(req.sesion.user.client_id) : null);
  appR.get('/cuenta/tiktok/conectar', (req, res) => {
    const c = clienteDeCuenta(req);
    if (!c) return res.redirect('/app/cuenta');
    if (!tiktokConfigured()) return res.redirect('/app/cuenta?error=' + encodeURIComponent('TikTok todavía no está disponible. Avísale a Kuper.'));
    res.redirect(tiktokAuthUrl(sign(`tiktok:${c.id}:${Date.now() + 15 * 60_000}:app`)));
  });
  appR.post('/cuenta/tiktok/desconectar', async (req, res) => {
    const c = clienteDeCuenta(req);
    if (!c) return res.redirect('/app/cuenta');
    const creds = db.clientCredentials(c);
    try { await revokeTikTok(creds.tiktok); } catch { /* se borra de todos modos */ }
    const { tiktok, ...rest } = creds;
    db.updateClient(c.id, { credentials: rest });
    db.logEvent({ clientId: c.id, tipo: 'tiktok_desconectado', detalle: 'desde la cuenta del cliente' });
    seg.auditar(req, 'tiktok_desconectado', c.nombre);
    res.redirect('/app/cuenta?ok=' + encodeURIComponent('TikTok desconectado. Borramos el acceso y tus tokens.'));
  });
  appR.post('/cuenta', (req, res) => {
    const u = req.sesion.user;
    if (!u) return res.redirect('/admin');
    const { actual = '', nueva = '', nueva2 = '' } = req.body;
    if (!verifyPassword(actual, u.password_hash)) return res.status(400).send(V.cuentaPage(u, { client: u.client_id ? db.getClient(u.client_id) : null, error: 'La contraseña actual no es correcta.' }));
    if (nueva.length < 10) return res.status(400).send(V.cuentaPage(u, { client: u.client_id ? db.getClient(u.client_id) : null, error: 'La nueva contraseña debe tener al menos 10 caracteres.' }));
    if (nueva !== nueva2) return res.status(400).send(V.cuentaPage(u, { client: u.client_id ? db.getClient(u.client_id) : null, error: 'Las contraseñas nuevas no coinciden.' }));
    db.setUserPassword(u.id, hashPassword(nueva));
    seg.auditar(req, 'clave_cambiada', '', u);
    const nu = db.getUser(u.id);
    setSession(res, `u:${nu.id}:${Date.now() + 12 * 3600_000}:${huella(nu)}`);
    res.send(V.cuentaPage(nu, { client: nu.client_id ? db.getClient(nu.client_id) : null, ok: 'Listo, tu contraseña cambió.' }));
  });
  // Verificación en dos pasos (Mi cuenta)
  const cliDe = (u) => (u.client_id ? db.getClient(u.client_id) : null);
  appR.post('/cuenta/2fa/iniciar', (req, res) => {
    const u = req.sesion.user; if (!u) return res.redirect('/admin');
    const secreto = seg.nuevoSecreto();
    res.send(V.cuentaPage(u, { client: cliDe(u), dosPasos: { secreto, url: seg.otpauthUrl(secreto, u.email), token: encrypt({ s: secreto, u: u.id, exp: Date.now() + 15 * 60_000 }) } }));
  });
  appR.post('/cuenta/2fa/activar', (req, res) => {
    const u = req.sesion.user; if (!u) return res.redirect('/admin');
    let t = null; try { t = decrypt(String(req.body.token || '')); } catch { /* token alterado */ }
    if (!t || t.u !== u.id || t.exp < Date.now()) return res.status(400).send(V.cuentaPage(u, { client: cliDe(u), error: 'Se venció el tiempo para activar. Empieza de nuevo.' }));
    if (!seg.verificarTotp(t.s, req.body.codigo)) return res.status(400).send(V.cuentaPage(u, { client: cliDe(u), error: 'Código incorrecto. Revisa que la hora de tu teléfono esté bien.', dosPasos: { secreto: t.s, url: seg.otpauthUrl(t.s, u.email), token: req.body.token } }));
    db.getDb().prepare('UPDATE users SET totp_enc = ? WHERE id = ?').run(encrypt({ s: t.s }), u.id);
    seg.auditar(req, '2fa_activado', '', u);
    res.send(V.cuentaPage(db.getUser(u.id), { client: cliDe(u), ok: 'Listo: desde ahora te pediremos un código de tu app al entrar.' }));
  });
  appR.post('/cuenta/2fa/quitar', (req, res) => {
    const u = db.getUser(req.sesion.user?.id); if (!u) return res.redirect('/admin');
    if (!u.totp_enc || !seg.verificarTotp(decrypt(u.totp_enc).s, req.body.codigo)) return res.status(400).send(V.cuentaPage(u, { client: cliDe(u), error: 'Código incorrecto.' }));
    db.getDb().prepare('UPDATE users SET totp_enc = NULL WHERE id = ?').run(u.id);
    seg.auditar(req, '2fa_quitado', '', u);
    res.send(V.cuentaPage(db.getUser(u.id), { client: cliDe(u), ok: 'Quitaste la verificación en dos pasos.' }));
  });
  app.use('/app', appR);

  // ------------------------------------------------------------ admin
  const admin = express.Router();
  admin.use(requireAdmin);

  // Usuarios del panel
  const usersView = (req, extra = {}) => V.usersPage(db.listUsers().map((u) => ({ ...u, extras: u.rol === 'cliente' ? db.marcasExtra(u.id) : [] })), db.listClients(), { filtro: Number(req.query.c) || null, bitacora: seg.bitacora(40), ...extra });
  admin.get('/usuarios', (req, res) => res.send(usersView(req)));
  admin.post('/usuarios', (req, res) => {
    const password = tempPassword();
    try {
      const u = db.createUser({ email: req.body.email, nombre: req.body.nombre, rol: req.body.rol, client_id: req.body.client_id, password_hash: hashPassword(password), permiso: req.body.caja === '1' ? 'caja' : null });
      if (u.rol === 'cliente' && req.body.marcas) db.setMarcasExtra(u.id, req.body.marcas);
      db.logEvent({ clientId: u.client_id, tipo: 'usuario_creado', detalle: `${u.email} (${u.rol})` });
      seg.auditar(req, 'usuario_creado', `${u.email} (${u.rol})`);
      res.send(usersView(req, { creado: { nombre: u.nombre, email: u.email, password }, filtro: u.client_id }));
    } catch (e) { res.status(400).send(usersView(req, { error: e.message })); }
  });
  admin.param('uid', (req, res, next, id) => { req.usuario = db.getUser(Number(id)); return req.usuario ? next() : res.status(404).send('Usuario no encontrado'); });
  admin.post('/usuarios/:uid/clave', (req, res) => {
    const password = tempPassword();
    db.setUserPassword(req.usuario.id, hashPassword(password));
    seg.auditar(req, 'clave_reiniciada', req.usuario.email);
    res.send(usersView(req, { creado: { nombre: req.usuario.nombre, email: req.usuario.email, password }, filtro: req.usuario.client_id }));
  });
  admin.post('/usuarios/:uid/activo', (req, res) => {
    if (req.sesion.user?.id === req.usuario.id) return res.status(400).send(usersView(req, { error: 'No puedes bloquearte a ti mismo.' }));
    db.setUserActivo(req.usuario.id, !req.usuario.activo); seg.auditar(req, req.usuario.activo ? 'usuario_bloqueado' : 'usuario_activado', req.usuario.email); res.redirect('/admin/usuarios');
  });
  admin.post('/usuarios/:uid/eliminar', (req, res) => {
    if (req.sesion.user?.id === req.usuario.id) return res.status(400).send(usersView(req, { error: 'No puedes eliminarte a ti mismo.' }));
    db.deleteUser(req.usuario.id); seg.auditar(req, 'usuario_eliminado', req.usuario.email); res.redirect('/admin/usuarios');
  });
  admin.post('/usuarios/:uid/marcas', (req, res) => {
    if (req.usuario.rol !== 'cliente') return res.status(400).send(usersView(req, { error: 'Solo los usuarios de cliente tienen marcas de grupo.' }));
    const ids = db.setMarcasExtra(req.usuario.id, req.body.marcas || []);
    seg.auditar(req, 'marcas_grupo', `${req.usuario.email}: ${ids.length} marcas extra`);
    res.redirect('/admin/usuarios');
  });
  admin.post('/usuarios/:uid/caja', (req, res) => {
    db.setUserPermiso(req.usuario.id, req.usuario.permiso === 'caja' ? null : 'caja');
    seg.auditar(req, 'permiso_caja', `${req.usuario.email}: ${req.usuario.permiso === 'caja' ? 'acceso completo' : 'solo caja'}`);
    res.redirect('/admin/usuarios');
  });
  admin.post('/usuarios/:uid/quitar-2fa', (req, res) => {
    db.getDb().prepare('UPDATE users SET totp_enc = NULL WHERE id = ?').run(req.usuario.id);
    seg.auditar(req, '2fa_quitado_por_admin', req.usuario.email); res.redirect('/admin/usuarios');
  });

  admin.get('/pulso.json', async (_req, res) => {
    const p = await pulse(db.listClients(), { conCitas: false });
    res.json({ ...p, feedHtml: feedHtml(p.feed) });
  });
  admin.get('/', async (_req, res) => {
    const clients = db.listClients();
    const counts = {};
    for (const p of db.listPosts({ limit: 2000 })) {
      if (!['pendiente', 'necesita_asset', 'aprobado', 'publicado', 'error', 'error_generacion'].includes(p.status)) continue;
      (counts[p.client_id] ??= {})[p.status] = (counts[p.client_id][p.status] || 0) + 1;
    }
    res.send(V.dashboardPage(clients, counts, await pulse(clients), Object.fromEntries(clients.map((c) => [c.id, db.getBilling(c.id)]))));
  });

  function parseClientForm(body, existingCreds = {}) {
    let perfil, cfg;
    try { perfil = JSON.parse(body.perfil); } catch (e) { throw new Error(`Perfil de marca: JSON inválido (${e.message})`); }
    try { cfg = JSON.parse(body.config); } catch (e) { throw new Error(`Configuración de redes: JSON inválido (${e.message})`); }
    if (!perfil.cliente || !Array.isArray(perfil.pilares_de_contenido) || !perfil.pilares_de_contenido.length) {
      throw new Error('El perfil necesita "cliente" y al menos un pilar en "pilares_de_contenido".');
    }
    for (const [k, v] of Object.entries(cfg)) {
      if (k === 'respuesta_palabra_clave' || k === 'agenda' || k === 'plan') continue;
      if (k === 'notificaciones') {
        if (v.email && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(String(v.email).trim())) throw new Error('notificaciones: "email" no es un correo válido');
        continue;
      }
      // Ajustes internos que no son redes (mascota_path, temas_pendientes, sin_factura…): no son objetos de red.
      if (!db.PLATFORMS.includes(k) && (v === null || typeof v !== 'object' || Array.isArray(v))) continue;
      if (!db.PLATFORMS.includes(k)) throw new Error(`Red no soportada: ${k} (usa ${db.PLATFORMS.join(', ')})`);
      if (v.activo) freqDays(v.frecuencia || 'semanal');
      if (v.hora && !/^\d{2}:\d{2}$/.test(v.hora)) throw new Error(`${k}: "hora" debe ser HH:MM`);
    }
    const keep = (nv, old) => (nv?.trim() ? nv.trim() : old);
    // Tokens pegados con espacios, saltos de línea, comillas o el nombre de la variable del .env.
    const tok = (nv, old) => {
      const v = String(nv ?? '').replace(/^\s*[A-Z_]+\s*=/, '').replace(/["'\s$]/g, '');
      return v ? v : old;
    };
    // Se parte de lo que ya tenía: este formulario solo cambia sus campos; lo que se conecta en otras pantallas
    // (WhatsApp, correo, cobros, Airtable, carritos, conversiones de Meta…) se conserva.
    const credentials = {
      ...existingCreds,
      meta: {
        ...(existingCreds.meta || {}),
        page_id: keep(body.meta_page_id, existingCreds.meta?.page_id),
        ig_user_id: keep(body.meta_ig_user_id, existingCreds.meta?.ig_user_id),
        page_token: tok(body.meta_page_token, existingCreds.meta?.page_token),
        ads_token: tok(body.meta_ads_token, existingCreds.meta?.ads_token),
      },
      linkedin: {
        org_id: keep(body.li_org_id, existingCreds.linkedin?.org_id),
        access_token: tok(body.li_access_token, existingCreds.linkedin?.access_token),
      },
      api_key: existingCreds.api_key, // llave del agente de WhatsApp (se genera en el panel)
      agente_url: existingCreds.agente_url, // dónde vive el agente (para responder desde el panel)
      tiktok: existingCreds.tiktok, // se conecta con el botón "Conectar TikTok", no desde el formulario
      dry_run: body.dry_run === '1',
    };
    return { nombre: body.nombre.trim(), perfil, config: cfg, credentials };
  }

  admin.get('/clientes/nuevo', (_req, res) => res.send(V.clientFormPage(null)));
  admin.post('/clientes/nuevo', (req, res) => {
    try {
      const data = parseClientForm(req.body);
      // Servicios elegidos al crear: si no contrató redes, ninguna red queda activa (no se generan posts).
      const servicios = Object.fromEntries(Object.keys(plan.SERVICIOS).map((k) => [k, req.body[`servicio_${k}`] === '1']));
      if (!servicios.redes) for (const p of db.PLATFORMS) if (data.config[p]) data.config[p] = { ...data.config[p], activo: false };
      data.config.plan = { ...(data.config.plan || {}), servicios };
      const c = db.createClient({ slug: String(req.body.slug || '').trim(), ...data });
      res.redirect(`/admin/clientes/${c.id}`);
    } catch (e) {
      res.status(400).send(V.clientFormPage(null, { error: e.message }));
    }
  });

  const clientView = (c, error, notice, posts, view = {}) => V.clientFormPage(c, {
    error, notice, leadsCount: db.contarLeads(c.id), billing: db.getBilling(c.id), ...view, competitors: db.listCompetitors(c.id), report: db.latestCompetitorReport(c.id),
    posts: posts || db.listPosts({ clientId: c.id, limit: 400 }), creds: db.clientCredentials(c), keywordReplies: db.keywordReplies(c.id),
  });

  admin.param('cid', (req, res, next, id) => {
    req.client = db.getClient(Number(id));
    return req.client ? next() : res.status(404).send('Cliente no encontrado');
  });
  const verAcuses = (req, res, extra = {}) => res.status(extra.error ? 400 : 200).send(V.acusesPage(req.client, { aj: acuses.ajustes(req.client), wa: waSignup.estado(req.client), NOMBRES: acuses.NOMBRES, ok: req.query.ok ? 'Guardado.' : '', ...extra }));
  admin.get('/clientes/:cid/acuses', (req, res) => verAcuses(req, res));
  admin.post('/clientes/:cid/acuses', (req, res) => {
    try { acuses.guardar(req.client, req.body || {}); seg.auditar(req, 'acuses_ajustes', `${req.client.nombre}: ${req.body.modo}`); res.redirect(`/admin/clientes/${req.client.id}/acuses?ok=1`); }
    catch (e) { verAcuses(req, res, { error: e.message, borrador: req.body }); }
  });
  admin.post('/clientes/:cid/acuses/probar', async (req, res) => {
    const texto = String(req.body.texto || '').trim().slice(0, 1000), c = { nombre: 'Ana', telefono: '525500000000', tipo: req.body.tipo === 'socio' ? 'socio' : 'cliente' };
    if (!texto) return verAcuses(req, res, { error: 'Escribe un mensaje para probar.' });
    try { const r = await acuses.clasificar(c, [texto]); verAcuses(req, res, { prueba: { texto, tipo: c.tipo, ...r, respuesta: r.categoria === 'nada' ? '' : acuses.frase(acuses.ajustes(req.client), c, r.categoria, '', r.tema) } }); }
    catch (e) { verAcuses(req, res, { error: `No pude probarlo: ${e.message}` }); }
  });
  admin.get('/clientes/:cid', async (req, res, next) => {
    if (req.query.tab === 'reporte') {
      const mes = /^\d{4}-\d{2}$/.test(req.query.mes || '') ? req.query.mes : metricas.mesActual();
      return res.send(reportePage(req.client, metricas.resumenMes(req.client, mes), { base: `/admin/clientes/${req.client.id}?tab=reporte&`, meses: metricas.ultimosMeses(), side: V.adminSide() }));
    }
    const view = { tab: String(req.query.tab || 'posts'), filtro: String(req.query.f || ''), red: String(req.query.red || '') };
    if (view.tab === 'leads') { view.verAjenas = req.query.ajenas === '1'; view.aviso = String(req.query.aviso || '').slice(0, 200); view.leads = db.listLeads(req.client.id, { ajenas: view.verAjenas, limit: 1000 }); view.chats = db.leadMessageCounts(req.client.id); view.campanaSel = String(req.query.campana || ''); }
    if (view.tab === 'ventas') { view.prospectos = prospeccion.listar(req.client.id); view.ventasActivo = prospeccion.activo(req.client.id); view.placesListo = !!config.googlePlacesKey; }
    if (view.tab === 'blog') return res.redirect(`/admin/clientes/${req.client.id}/blog`);
    if (view.tab === 'comentarios') return res.redirect(`/admin/clientes/${req.client.id}/comentarios`);
    if (view.tab === 'llamadas') { view.llamadas = llamadas.listar(req.client.id); view.llamadasMes = llamadas.delMes(req.client.id, metricas.mesActual()); }
    if (view.tab === 'citas') {
      const cfg = agenda.agendaCfg(req.client);
      try { view.citas = cfg.calendar_id ? agenda.groupRecurring(await agenda.upcomingEvents(cfg.calendar_id)) : null; } catch (e) { view.citasError = e.message; }
      view.agendaCfg = cfg; view.saEmail = agenda.serviceAccount()?.client_email || null; view.todo = req.query.todo === '1';
    }
    res.send(clientView(req.client, req.query.error ? String(req.query.error).slice(0, 300) : undefined, req.query.ok ? String(req.query.ok) : undefined, await withTikTokInfo(req.client, db.listPosts({ clientId: req.client.id, limit: 400 })), view));
  });
  // ------------------------------------------------------------ agente de blog
  const blogView = (c, { sitio = '', error, ok } = {}) => {
    const sitios = blog.listarSitios(c.id);
    const sel = sitio === 'nuevo' ? -1 : Number(sitio) || sitios[0]?.id || null;
    return clientView(c, error, ok, undefined, { tab: 'blog', blog: {
      sitios, sel, articulos: sel > 0 ? blog.listarArticulos(sel) : [], pexelsListo: !!config.pexelsApiKey,
      iaLista: !!(config.geminiTextApiKey || process.env.ANTHROPIC_API_KEY || config.mockLlm), panelUrl: config.publicBaseUrl,
    } });
  };
  const sitioDe = (req) => { const s = blog.getSitio(Number(req.params.sid)); return s && s.client_id === req.client.id ? s : null; };
  admin.get('/clientes/:cid/blog', (req, res) => res.send(blogView(req.client, { sitio: String(req.query.sitio || ''), error: req.query.error ? String(req.query.error).slice(0, 300) : undefined, ok: req.query.ok ? String(req.query.ok).slice(0, 200) : undefined })));
  admin.post('/clientes/:cid/blog/sitios', (req, res) => {
    try { const s = blog.guardarSitio(req.client.id, blog.parseSitio(req.body)); res.redirect(303, `/admin/clientes/${req.client.id}/blog?sitio=${s.id}&ok=Sitio agregado`); }
    catch (e) { res.status(400).send(blogView(req.client, { sitio: 'nuevo', error: e.message })); }
  });
  admin.post('/clientes/:cid/blog/sitios/:sid', (req, res) => {
    const s = sitioDe(req); if (!s) return res.status(404).send('Sitio no encontrado');
    try { blog.guardarSitio(req.client.id, blog.parseSitio(req.body), s.id); res.redirect(303, `/admin/clientes/${req.client.id}/blog?sitio=${s.id}&ok=Sitio guardado`); }
    catch (e) { res.status(400).send(blogView(req.client, { sitio: String(s.id), error: e.message })); }
  });
  admin.post('/clientes/:cid/blog/sitios/:sid/borrar', (req, res) => {
    const s = sitioDe(req); if (!s) return res.status(404).send('Sitio no encontrado');
    for (const a of blog.listarArticulos(s.id, { limit: 100000 })) blog.borrarArticulo(a.id);
    blog.borrarSitio(req.client.id, s.id);
    res.redirect(303, `/admin/clientes/${req.client.id}/blog?ok=Sitio borrado`);
  });
  admin.post('/clientes/:cid/blog/sitios/:sid/generar', (req, res) => {
    const s = sitioDe(req); if (!s) return res.status(404).send('Sitio no encontrado');
    const tema = String(req.body.tema || '').trim().slice(0, 300), back = `/admin/clientes/${req.client.id}/blog?sitio=${s.id}`;
    if (req.body.accion === 'cola') {
      try { blog.agregarTemaBlog(s.id, tema); return res.redirect(303, `${back}&ok=${encodeURIComponent('Tema guardado para el siguiente artículo')}`); }
      catch (e) { return res.redirect(303, `${back}&error=${encodeURIComponent(e.message)}`); }
    }
    blog.generarArticulo(s.id, { tema, categoria: String(req.body.categoria || '') }).catch(() => {});
    res.redirect(303, `${back}&ok=${encodeURIComponent('Escribiendo el artículo (1 a 3 minutos)…')}`);
  });
  admin.post('/clientes/:cid/blog/sitios/:sid/manual', async (req, res) => {
    const s = sitioDe(req); if (!s) return res.status(404).send('Sitio no encontrado');
    try {
      const a = await blog.articuloManual(s.id, { ...req.body, publicar: req.body.publicar === '1' });
      res.redirect(303, `/admin/blog/articulos/${a.id}`);
    } catch (e) { res.redirect(303, `/admin/clientes/${req.client.id}/blog?sitio=${s.id}&error=${encodeURIComponent(e.message)}`); }
  });
  admin.param('aid', (req, res, next, id) => {
    req.articulo = blog.getArticulo(Number(id));
    req.sitio = req.articulo && blog.getSitio(req.articulo.sitio_id);
    req.client = req.sitio && db.getClient(req.sitio.client_id);
    return req.client ? next() : res.status(404).send('Artículo no encontrado');
  });
  const volverArt = (req, res, ok) => res.redirect(303, `/admin/blog/articulos/${req.articulo.id}${ok ? `?ok=${encodeURIComponent(ok)}` : ''}`);
  admin.get('/blog/articulos/:aid', (req, res) => res.send(V.blogArticuloPage(req.articulo, req.sitio, req.client, { panelUrl: config.publicBaseUrl, ok: req.query.ok ? String(req.query.ok).slice(0, 300) : '' })));
  admin.post('/blog/articulos/:aid/publicar', (req, res) => { try { blog.publicar(req.articulo.id); volverArt(req, res); } catch (e) { res.status(400).send(e.message); } });
  admin.post('/blog/articulos/:aid/despublicar', (req, res) => { blog.despublicar(req.articulo.id); volverArt(req, res); });
  admin.post('/blog/articulos/:aid/rechazar', (req, res) => { blog.rechazar(req.articulo.id); volverArt(req, res); });
  admin.post('/blog/articulos/:aid/imagen', (req, res, next) => upload.single('archivo')(req, res, (e) => (e ? volverArt(req, res, `Error: ${e.message}`) : next())), async (req, res) => {
    try {
      await blog.cambiarImagen(req.articulo.id, { archivo: req.file || null, busqueda: req.body.busqueda, quitar: req.body.accion === 'quitar', alt: req.body.imagen_alt });
      volverArt(req, res, 'Imagen actualizada');
    } catch (e) { volverArt(req, res, `Error: ${e.message}`); }
  });
  admin.post('/blog/articulos/:aid/editar', (req, res) => { blog.editar(req.articulo.id, req.body || {}); volverArt(req, res); });
  admin.post('/blog/articulos/:aid/borrar', (req, res) => {
    const back = `/admin/clientes/${req.client.id}/blog?sitio=${req.sitio.id}&ok=Artículo borrado`;
    blog.borrarArticulo(req.articulo.id);
    res.redirect(303, back);
  });

  // Borrar todos los posts con error o rechazados de un cliente.
  admin.post('/clientes/:cid/limpiar', (req, res) => {
    const ps = db.listPosts({ clientId: req.client.id, statuses: pipe.DELETABLE, limit: 1000 });
    ps.forEach((p) => pipe.deletePost(p.id));
    res.redirect(`/admin/clientes/${req.client.id}?tab=posts&f=descartados&ok=${encodeURIComponent(`${ps.length} posts eliminados`)}`);
  });
  admin.post('/clientes/:cid', (req, res) => {
    try {
      const data = parseClientForm(req.body, db.clientCredentials(req.client));
      if (req.client.config.plan) data.config.plan = req.client.config.plan; // el plan se edita en su propia tarjeta
      db.updateClient(req.client.id, { ...data, activo: req.body.activo === '1' });
      pipe.resetKeywordPause(req.client.id);
      res.redirect(`/admin/clientes/${req.client.id}?tab=config&ok=Guardado`);
    } catch (e) {
      res.status(400).send(clientView(req.client, e.message, undefined, undefined, { tab: 'config' }));
    }
  });
  // ------------------------------------------------------------ agente de ventas (prospección)
  const ventasUrl = (c, msg, error) => `/admin/clientes/${c.id}?tab=ventas&${error ? 'error' : 'ok'}=${encodeURIComponent(msg)}`;
  admin.post('/clientes/:cid/ventas/buscar', async (req, res) => {
    try {
      const r = await prospeccion.buscar(req.client, { giro: req.body.giro, ciudad: req.body.ciudad, cuantas: Number(req.body.cuantas) || 20 });
      res.redirect(ventasUrl(req.client, `Encontré ${r.encontradas} negocios; ${r.nuevas} nuevos con teléfono quedaron en la lista.`));
    } catch (e) { res.redirect(ventasUrl(req.client, e.message, true)); }
  });
  admin.post('/clientes/:cid/ventas/importar', (req, res) => {
    const r = prospeccion.importar(req.client, req.body.lista);
    const msg = `${r.nuevas} empresas nuevas en la lista${r.repetidas ? `, ${r.repetidas} ya estaban` : ''}${r.invalidas.length ? `. Sin empresa o teléfono válido: ${r.invalidas.slice(0, 3).join(' / ')}${r.invalidas.length > 3 ? '…' : ''}` : ''}.`;
    res.redirect(ventasUrl(req.client, msg, !r.nuevas && r.invalidas.length > 0));
  });
  admin.post('/clientes/:cid/ventas/repep', (req, res) => {
    const r = prospeccion.aplicarRepep(req.client.id, req.body.numeros);
    seg.auditar(req, 'repep_revisado', `${req.client.nombre}: ${r.bloqueados} en REPEP, ${r.revisados} revisados`);
    res.redirect(ventasUrl(req.client, `Listo: ${r.bloqueados} pasaron a "No llamar" y ${r.revisados} quedaron revisados y listos para llamar.`));
  });
  admin.post('/clientes/:cid/ventas/activo', (req, res) => {
    prospeccion.setActivo(req.client.id, req.body.on === '1');
    seg.auditar(req, 'ventas_llamadas', `${req.client.nombre}: ${req.body.on === '1' ? 'activas' : 'en pausa'}`);
    res.redirect(ventasUrl(req.client, req.body.on === '1' ? 'Llamadas automáticas activadas.' : 'Llamadas automáticas en pausa.'));
  });
  admin.post('/clientes/:cid/ventas/:pid', (req, res) => {
    try {
      if (req.body.accion === 'borrar') prospeccion.borrar(req.client.id, Number(req.params.pid));
      else prospeccion.marcar(req.client.id, Number(req.params.pid), String(req.body.estado));
      res.redirect(`/admin/clientes/${req.client.id}?tab=ventas`);
    } catch (e) { res.redirect(ventasUrl(req.client, e.message, true)); }
  });
  admin.post('/clientes/:cid/plan', (req, res) => {
    try {
      const b = req.body, num = (v, d) => (Number.isFinite(Number(v)) && v !== '' ? Math.max(0, Number(v)) : d);
      const actual = plan.planDe(req.client);
      const nuevo = {
        servicios: Object.fromEntries(Object.keys(plan.SERVICIOS).map((k) => [k, b[`servicio_${k}`] === '1'])),
        posts_semana: num(b.posts_semana, actual.posts_semana), extra_gratis_mes: num(b.extra_gratis_mes, actual.extra_gratis_mes), precio_extra: num(b.precio_extra, actual.precio_extra),
        conceptos: plan.parseConceptos(b.conceptos),
        cobro: plan.COBROS[b.cobro] ? b.cobro : 'stripe',
        prueba_hasta: /^\d{4}-\d{2}-\d{2}$/.test(b.prueba_hasta || '') ? b.prueba_hasta : '',
        iva: plan.IVAS[b.iva] ? b.iva : plan.ivaDe(req.client),
      };
      db.updateClient(req.client.id, { config: { ...req.client.config, plan: nuevo } });
      seg.auditar(req, 'plan_actualizado', req.client.nombre);
      db.logEvent({ clientId: req.client.id, tipo: 'plan_actualizado', detalle: Object.entries(nuevo.servicios).filter(([, v]) => v).map(([k]) => k).join(', ') });
      res.redirect(`/admin/clientes/${req.client.id}?tab=config&ok=Plan guardado`);
    } catch (e) {
      res.status(400).send(clientView(req.client, e.message, undefined, undefined, { tab: 'config' }));
    }
  });
  admin.post('/clientes/:cid/probar', async (req, res) => {
    const r = await checkConnections(db.clientCredentials(req.client));
    const ok = r.filter((x) => x.ok).map((x) => x.texto).join(' · ');
    const bad = r.filter((x) => !x.ok).map((x) => x.texto).join(' · ');
    res.send(clientView(req.client, bad || undefined, ok || undefined, undefined, { tab: 'config' }));
  });
  // TikTok: el cliente (o la agencia con su sesión) autoriza la app de la agencia.
  admin.get('/clientes/:cid/tiktok/conectar', (req, res) => {
    if (!tiktokConfigured()) return res.status(400).send(clientView(req.client, 'Falta TIKTOK_CLIENT_KEY y TIKTOK_CLIENT_SECRET en el .env del servidor.'));
    res.redirect(tiktokAuthUrl(sign(`tiktok:${req.client.id}:${Date.now() + 15 * 60_000}`)));
  });
  admin.post('/clientes/:cid/tiktok/desconectar', async (req, res) => {
    const creds = db.clientCredentials(req.client);
    let aviso = 'TikTok desconectado. Al volver a conectar, TikTok pedirá iniciar sesión y autorizar de nuevo.';
    try { await revokeTikTok(creds.tiktok); } catch (e) { aviso += ` (${e.message}; se borró de todos modos)`; }
    const { tiktok, ...rest } = creds;
    db.updateClient(req.client.id, { credentials: rest });
    db.logEvent({ clientId: req.client.id, tipo: 'tiktok_desconectado', detalle: '' });
    res.send(clientView(db.getClient(req.client.id), undefined, aviso, undefined, { tab: 'config' }));
  });
  admin.post('/clientes/:cid/aviso-prueba', async (req, res) => {
    const to = String(req.body.to || req.client.config.notificaciones?.email || '').trim();
    try {
      if (!to) throw new Error('Pon un correo para la prueba o configura "notificaciones": { "email": "…" }.');
      const n = await sendTestDigest(req.client, to);
      res.send(clientView(req.client, undefined, `Correo de prueba enviado a ${to} (${n} posts).`, undefined, { tab: 'config' }));
    } catch (e) {
      res.status(400).send(clientView(req.client, `Correo de prueba: ${e.message}`, undefined, undefined, { tab: 'config' }));
    }
  });
  admin.post('/clientes/:cid/llave-api', (req, res) => {
    const creds = db.clientCredentials(req.client);
    db.updateClient(req.client.id, { credentials: { ...creds, api_key: randomToken(24) } });
    seg.auditar(req, 'llave_api_generada', req.client.nombre);
    res.redirect(`/admin/clientes/${req.client.id}?tab=config&ok=Llave%20nueva%20generada`);
  });
  chatRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  embudoRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  // Importar contactos de Leadsales (CSV): primero vista previa, después se confirma. Solo administradores.
  const subirCsv = multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024 } });
  const dirImport = () => { const d = path.join(config.dataDir, 'importaciones'); fs.mkdirSync(d, { recursive: true }); return d; };
  admin.get('/clientes/:cid/importar', (req, res) => res.send(V.importarPage(req.client, {})));
  admin.post('/clientes/:cid/importar', (req, res, next) => subirCsv.single('archivo')(req, res, (e) => (e ? res.status(400).send(V.importarPage(req.client, { error: e.message })) : next())), (req, res) => {
    try {
      if (!req.file) throw new Error('Sube el archivo CSV que exportaste de Leadsales.');
      const texto = req.file.buffer.toString('utf8');
      const leido = importar.leerContactos(texto, req.client);
      const token = randomToken(12);
      fs.writeFileSync(path.join(dirImport(), `${req.client.id}-${token}.csv`), texto);
      res.send(V.importarPage(req.client, { leido, token }));
    } catch (e) { res.status(400).send(V.importarPage(req.client, { error: e.message })); }
  });
  admin.post('/clientes/:cid/importar/confirmar', (req, res) => {
    const token = String(req.body.token || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const archivo = path.join(dirImport(), `${req.client.id}-${token}.csv`);
    try {
      if (!token || !fs.existsSync(archivo)) throw new Error('La vista previa venció. Sube el archivo otra vez.');
      const r = importar.importar(req.client, importar.leerContactos(fs.readFileSync(archivo, 'utf8'), req.client));
      fs.rmSync(archivo, { force: true }); // el CSV no se queda en el servidor
      seg.auditar(req, 'importacion_contactos', `${req.client.nombre}: ${r.nuevos} nuevos, ${r.actualizados} actualizados`);
      res.redirect(`/admin/clientes/${req.client.id}/embudo?ok=1&importados=${r.nuevos + r.actualizados}`);
    } catch (e) { res.status(400).send(V.importarPage(req.client, { error: e.message })); }
  });
  conocimientoRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  comentariosRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  difusionRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  cuponesRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  cobrosRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  correoRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  anunciosRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  carritosRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  pedidosRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  equipoRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  asistenteRoutes(admin, (req) => `/admin/clientes/${req.client.id}`, { prefix: '/clientes/:cid' });
  admin.post('/clientes/:cid/agente-url', (req, res) => {
    const raw = String(req.body.agente_url || '').trim().replace(/\/+$/, '');
    if (raw && !/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w.-]*)*$/i.test(raw)) return res.status(400).send(clientView(req.client, 'La URL del agente debe empezar con https:// (ej. https://agente.kuper.mx)', undefined, undefined, { tab: 'config' }));
    db.updateClient(req.client.id, { credentials: { ...db.clientCredentials(req.client), agente_url: raw || undefined } });
    db.logEvent({ clientId: req.client.id, tipo: 'agente_url', detalle: raw || '(quitada)' });
    res.redirect(`/admin/clientes/${req.client.id}?tab=config&ok=URL del agente guardada`);
  });
  admin.get('/clientes/:cid/leads.csv', (req, res) => enviarCsv(req, res));
  // RFC de un cliente que ya está dado de alta en Factura.com (no hace falta que capture todo lo demás).
  admin.post('/clientes/:cid/rfc', (req, res) => {
    const rfc = String(req.body.rfc || '').toUpperCase().replace(/[\s-]/g, '');
    if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) return res.redirect(303, `/admin/clientes/${req.client.id}?tab=config&error=${encodeURIComponent('El RFC no es válido.')}`);
    const fiscal = req.client.config.fiscal || {};
    db.updateClient(req.client.id, { config: { ...req.client.config, fiscal: { ...(fiscal.rfc === rfc ? fiscal : {}), rfc, actualizado: new Date().toISOString() } } });
    seg.auditar(req, 'rfc_cliente', rfc);
    res.redirect(303, `/admin/clientes/${req.client.id}?tab=config&ok=${encodeURIComponent('RFC guardado')}`);
  });
  admin.post('/clientes/:cid/requiere-factura', (req, res) => {
    const sin = req.body.requiere !== '1';
    db.updateClient(req.client.id, { config: { ...req.client.config, sin_factura: sin } });
    seg.auditar(req, 'requiere_factura', sin ? 'no' : 'sí');
    res.redirect(303, `/admin/clientes/${req.client.id}?tab=config&ok=${encodeURIComponent(sin ? 'Este cliente no se factura' : 'Este cliente sí se factura')}`);
  });
  admin.get('/facturacion', async (req, res) => {
    let series = [], seriesError = '';
    if (facturacion.conectado()) { try { series = await facturacion.series(); } catch (e) { seriesError = e.message; } }
    res.send(V.facturacionPage({ ajustes: facturacion.ajustes(), conectado: facturacion.conectado(), sandbox: config.facturacom.sandbox, series, seriesError, facturas: facturacion.listar(), ok: String(req.query.ok || '').slice(0, 200), error: String(req.query.error || '').slice(0, 300) }));
  });
  admin.post('/facturacion', (req, res) => {
    try { facturacion.guardarAjustes(req.body || {}); res.redirect(303, '/admin/facturacion?ok=Ajustes guardados'); }
    catch (e) { res.redirect(303, `/admin/facturacion?error=${encodeURIComponent(e.message)}`); }
  });
  admin.post('/facturacion/reintentar', async (req, res) => {
    const n = await reintentarFacturas().catch(() => 0);
    res.redirect(303, `/admin/facturacion?ok=${encodeURIComponent(`${n} factura(s) reintentadas`)}`);
  });
  admin.get('/facturacion/:fid/:tipo', async (req, res) => {
    const fac = facturacion.listar({ limit: 100000 }).find((f) => f.id === Number(req.params.fid));
    try { await enviarArchivoFactura(res, fac, req.params.tipo); } catch (e) { res.status(404).send(e.message); }
  });
  rutasAjenas(admin, '/clientes/:cid', (req) => `/admin/clientes/${req.client.id}?tab=leads`);
  admin.post('/clientes/:cid/leads/:leadId', (req, res) => {
    db.setLeadEstado(req.client.id, Number(req.params.leadId), String(req.body.estado));
    res.redirect(`/admin/clientes/${req.client.id}?tab=leads`);
  });
  admin.post('/clientes/:cid/rotar-token', (req, res) => { db.rotatePortalToken(req.client.id); res.redirect(`/admin/clientes/${req.client.id}`); });
  admin.post('/clientes/:cid/logo', upload.single('archivo'), (req, res) => {
    if (req.file) db.updateClient(req.client.id, { logo_path: req.file.path });
    res.redirect(`/admin/clientes/${req.client.id}?tab=config`);
  });
  admin.post('/clientes/:cid/mascota', upload.single('archivo'), (req, res) => {
    const cfg = { ...req.client.config };
    if (req.body?.quitar) delete cfg.mascota_path;
    else if (req.file) cfg.mascota_path = req.file.path;
    db.updateClient(req.client.id, { config: cfg });
    res.redirect(`/admin/clientes/${req.client.id}?tab=config`);
  });
  admin.post('/clientes/:cid/paletas', (req, res) => {
    db.updateClient(req.client.id, { perfil: { ...req.client.perfil, paletas: parsePaletas(req.body.paletas) } });
    res.redirect(`/admin/clientes/${req.client.id}?tab=config`);
  });
  admin.post('/clientes/:cid/lineas', (req, res) => {
    const lineas = [].concat(req.body.linea || []).filter((l) => Object.hasOwn(LINEAS, l));
    db.updateClient(req.client.id, { perfil: { ...req.client.perfil, lineas_graficas: lineas } });
    res.redirect(`/admin/clientes/${req.client.id}?tab=config#lineas`);
  });
  // Desde Competencia: publicar a la hora recomendada (vale para los posts nuevos).
  admin.post('/clientes/:cid/hora-instagram', (req, res) => {
    const hora = String(req.body.hora || '');
    if (/^([01]\d|2[0-3]):00$/.test(hora)) db.updateClient(req.client.id, { config: { ...req.client.config, instagram: { ...(req.client.config.instagram || {}), hora } } });
    res.redirect(`/admin/clientes/${req.client.id}?tab=competencia`);
  });
  admin.post('/clientes/:cid/vetados', (req, res) => {
    const vetados = [...new Set(String(req.body.vetados || '').split(/\r?\n/).map((s) => s.trim().slice(0, 80)).filter(Boolean))].slice(0, 40);
    db.updateClient(req.client.id, { perfil: { ...req.client.perfil, temas_vetados: vetados } });
    res.redirect(`/admin/clientes/${req.client.id}?tab=config`);
  });
  admin.post('/clientes/:cid/competencia', (req, res) => {
    db.addCompetitor(req.client.id, req.body.handle, 'instagram', req.body.notas || '');
    res.redirect(`/admin/clientes/${req.client.id}?tab=competencia`);
  });
  admin.post('/clientes/:cid/competencia/:compId/borrar', (req, res) => {
    db.deleteCompetitor(req.client.id, Number(req.params.compId));
    res.redirect(`/admin/clientes/${req.client.id}?tab=competencia`);
  });
  admin.post('/clientes/:cid/analizar', async (req, res) => {
    try {
      await pipe.runCompetitorAnalysis(req.client.id);
      res.redirect(`/admin/clientes/${req.client.id}?tab=competencia`);
    } catch (e) {
      res.status(400).send(clientView(req.client, `Análisis de competencia: ${e.message}`, undefined, undefined, { tab: 'competencia' }));
    }
  });
  admin.post('/clientes/:cid/generar', (req, res) => {
    const plataforma = req.body.plataforma, tema = String(req.body.tema || '').trim().slice(0, 400);
    pipe.enqueue(`gen-${req.client.id}-${plataforma}-${Date.now()}`, () =>
      pipe.generateForPlatform(req.client.id, plataforma, { force: true, tema }).catch(() => {}));
    res.redirect(`/admin/clientes/${req.client.id}`);
  });

  // "Fechas que vienen": post de esa fecha, programado para ese día.
  admin.post('/clientes/:cid/fecha', (req, res) => {
    const f = fechas.proximas().find((x) => x.fecha === req.body.fecha), formato = String(req.body.formato || '');
    const plataforma = ['instagram', 'facebook'].find((p) => req.client.config[p]?.activo && !(p === 'facebook' && req.client.config.facebook.reusar_instagram));
    if (!f || !plataforma || !['video_animado', 'carrusel', 'imagen_estatica'].includes(formato)) return res.status(400).send(clientView(req.client, 'No se pudo crear: esa fecha ya pasó o la marca no tiene Instagram ni Facebook activos.'));
    pipe.enqueue(`gen-${req.client.id}-${plataforma}-${Date.now()}`, () =>
      pipe.generateForPlatform(req.client.id, plataforma, { force: true, tema: f.tema, formato, fecha: f.fecha }).catch(() => {}));
    res.redirect(`/admin/clientes/${req.client.id}`);
  });
  admin.post('/clientes/:cid/temas', (req, res) => { // desde Competencia: "Usar este tema"
    try { pipe.agregarTema(req.client.id, req.body.tema); res.redirect(`/admin/clientes/${req.client.id}?tab=competencia`); }
    catch (e) { res.status(400).send(clientView(req.client, e.message, undefined, undefined, { tab: 'competencia' })); }
  });
  admin.post('/clientes/:cid/temas/:i/quitar', (req, res) => { pipe.quitarTema(req.client.id, Number(req.params.i)); res.redirect(`/admin/clientes/${req.client.id}`); });

  admin.param('pid', (req, res, next, id) => {
    req.post = db.getPost(Number(id));
    return req.post ? next() : res.status(404).send('Post no encontrado');
  });
  admin.get('/posts/:pid', async (req, res) => {
    const client = db.getClient(req.post.client_id);
    await withTikTokInfo(client, [req.post]);
    res.send(V.postAdminPage(req.post, client, db.postEvents(req.post.id)));
  });
  // Publicar puede tardar minutos (Instagram procesa el video): se hace en segundo plano y la página
  // se recarga sola mientras dice "Publicando". Si no, el proxy corta la espera y muestra 502.
  admin.post('/posts/:pid/publicar', (req, res) => {
    const id = req.post.id;
    pipe.publishOne(id).catch((e) => console.error('[publicar]', id, e.message));
    res.redirect(303, `/admin/posts/${id}`);
  });
  // Regresa a la página desde donde se picó el botón (solo rutas del admin de este mismo sitio).
  const volverA = (req, otro) => { try { const u = new URL(req.get('referer') || ''); return u.host === req.get('host') && u.pathname.startsWith('/admin/') ? u.pathname + u.search : otro; } catch { return otro; } };
  admin.post('/posts/:pid/marcar-publicado', (req, res) => {
    const id = req.post.id;
    if (db.transitionPost(id, ['error'], 'publicado')) {
      db.updatePost(id, { published_at: new Date().toISOString(), error: null });
      db.logEvent({ postId: id, clientId: req.post.client_id, tipo: 'marcado_publicado', detalle: 'Ya había salido en la red (marcado a mano)' });
    }
    res.redirect(303, volverA(req, `/admin/posts/${id}`));
  });
  admin.post('/posts/:pid/historia', (req, res) => {
    const id = req.post.id;
    pipe.publishStoryOf(id).catch(() => {});
    res.redirect(303, volverA(req, `/admin/posts/${id}`));
  });
  admin.post('/posts/:pid/eliminar', (req, res) => {
    const cid = req.post.client_id;
    pipe.deletePost(req.post.id);
    res.redirect(`/admin/clientes/${cid}?tab=posts&f=descartados&ok=Post%20eliminado`);
  });
  postActions(admin, (req) => `/admin/posts/${req.post.id}`);
  app.use('/admin', admin);

  // ------------------------------------------------------------ página pública para agendar
  // /agendar/<slug>?n=Nombre&tel=52155...  (el agente de WhatsApp manda este link en un botón)
  const bookingClient = (req, res) => {
    const c = db.listClients().find((x) => x.slug === req.params.slug);
    if (!c || !agenda.agendaCfg(c).calendar_id || c.config.agenda?.publica === false) { res.status(404).send('Página no encontrada'); return null; }
    res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('Referrer-Policy', 'no-referrer');
    return c;
  };
  const intentos = new Map(); // ip -> [ts] (máx. 6 reservas por hora por IP)
  const limitado = (ip) => {
    const t = Date.now(), list = (intentos.get(ip) || []).filter((x) => t - x < 3600_000);
    intentos.set(ip, list);
    if (list.length >= 6) return true;
    list.push(t); return false;
  };
  const bookingView = async (c, form = {}, error = '') => {
    let slots = [];
    try { slots = await agenda.availability(c, { dias: 14 }); } catch (e) { console.error('[agendar]', e.message); error ||= 'No pudimos cargar los horarios. Intenta en unos minutos.'; }
    return V.bookingPage(c, { slots, form, error, duracion: agenda.agendaCfg(c).duracion_min });
  };
  app.get('/agendar/:slug', async (req, res) => {
    const c = bookingClient(req, res); if (!c) return;
    res.send(await bookingView(c, { nombre: String(req.query.n || '').slice(0, 80), telefono: String(req.query.tel || '').replace(/[^\d+]/g, '').slice(0, 20) }));
  });
  app.post('/agendar/:slug', async (req, res) => {
    const c = bookingClient(req, res); if (!c) return;
    const form = { inicio: String(req.body.inicio || ''), nombre: String(req.body.nombre || '').trim().slice(0, 80), telefono: String(req.body.telefono || '').trim().slice(0, 20), motivo: String(req.body.motivo || '').trim().slice(0, 200) };
    if (req.body.sitio) return res.status(400).send('Solicitud no válida');
    const digits = form.telefono.replace(/\D/g, '');
    if (!form.nombre || digits.length < 8 || digits.length > 15) return res.status(400).send(await bookingView(c, form, 'Escribe tu nombre y un número de WhatsApp válido.'));
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    if (limitado(ip)) return res.status(429).send(await bookingView(c, form, 'Demasiados intentos. Intenta más tarde o escríbenos por WhatsApp.'));
    const telefono = `+${digits.length === 10 ? `52${digits}` : digits}`;
    try {
      const cita = await agenda.book(c, { inicio: form.inicio, nombre: form.nombre, telefono, motivo: [form.motivo, 'Agendada desde la página de citas'].filter(Boolean).join(' · ') });
      db.upsertLead(c.id, { nombre: form.nombre, telefono, origen: 'web', estado: 'cita', cita_inicio: cita.inicio, cita_evento: cita.id });
      db.logEvent({ clientId: c.id, tipo: 'cita_agendada', detalle: `${form.nombre} ${cita.inicio} (página)` });
      res.send(V.bookingDone(c, cita, agenda.agendaCfg(c).link_reunion));
    } catch (e) {
      const msg = e instanceof agenda.SlotTaken ? 'Ese horario se acaba de ocupar. Elige otro, por favor.' : 'No pudimos agendar. Intenta de nuevo en unos minutos.';
      if (!(e instanceof agenda.SlotTaken)) console.error('[agendar]', e.message);
      res.status(409).send(await bookingView(c, { ...form, inicio: '' }, msg));
    }
  });

  // ------------------------------------------------------------ salas de juntas: página pública y reservas
  // /salas/<slug>: el cliente la pone en su web como popup (iframe) o como link. Las reservas entran como
  // "POR CONFIRMAR" en el Google Calendar de la sede y se avisa al equipo para mandar el link de pago.
  async function reservarSala(c, d) {
    const r = await salas.reservar(c, d);
    const tel = String(d.telefono || '').trim();
    let lead = null;
    try { if (tel) lead = db.upsertLead(c.id, { nombre: d.nombre, telefono: tel, ...(d.correo ? { email: String(d.correo).toLowerCase() } : {}), origen: d.origen === 'llamada' ? 'llamada' : d.origen === 'web' ? 'web' : 'whatsapp', estado: 'cita', cita_inicio: r.inicio, cita_evento: r.id }); }
    catch (e) { console.error('[salas] lead', e.message); }
    db.logEvent({ clientId: c.id, tipo: 'sala_reservada', detalle: `${r.espacio.sede} · ${d.nombre} · ${r.inicio} · ${r.horas} h (${d.origen || 'agente'})` });
    avisosAgente.recibir(c, { titulo: `Sala ${r.espacio.sede} por confirmar: mandar link de pago`, correo: true, urgente: false, telefono: tel || undefined, nombre: d.nombre, origen: d.origen === 'llamada' ? 'llamada' : 'whatsapp',
      texto: [`${d.nombre} apartó la sala de ${r.espacio.sede} el ${salas.fmtCuando(r.inicio)} por ${r.horas} ${r.horas === 1 ? 'hora' : 'horas'}${r.personas ? ` para ${r.personas} personas` : ''}.`,
        r.total ? `Total: $${r.total.toLocaleString('es-MX')} IVA incluido.` : '', d.empresa ? `Empresa: ${d.empresa}.` : '', d.correo ? `Correo: ${d.correo}.` : '',
        'Mándale el link de pago. Cuando pague, quita "POR CONFIRMAR" del título del evento en Google Calendar; si no paga 24 horas antes, borra el evento.'].filter(Boolean).join('\n') })
      .catch((e) => console.error('[salas] aviso', e.message));
    return { ...r, lead };
  }
  const salasClient = (req, res) => {
    const c = db.listClients().find((x) => x.slug === req.params.slug);
    const cfg = c && salas.activas(c);
    if (!cfg || cfg.publica === false) { res.status(404).send('Página no encontrada'); return null; }
    res.setHeader('X-Robots-Tag', 'noindex');
    // Se puede mostrar dentro de la página del cliente (popup): solo en sus dominios.
    const dominios = (cfg.dominios || []).map(String).filter((d) => /^https:\/\/[a-z0-9.*-]+(:\d+)?$/i.test(d));
    if (dominios.length) {
      res.removeHeader('X-Frame-Options');
      res.setHeader('Content-Security-Policy', String(res.getHeader('Content-Security-Policy') || '').replace("frame-ancestors 'self'", `frame-ancestors 'self' ${dominios.join(' ')}`));
    }
    return { c, cfg };
  };
  const intentosSala = new Map();
  const salaLimitada = (ip) => { const t = Date.now(), l = (intentosSala.get(ip) || []).filter((x) => t - x < 3600_000); intentosSala.set(ip, l); if (l.length >= 6) return true; l.push(t); return false; };
  const salasView = async (c, cfg, q, form = {}, error = '') => {
    const sel = salas.espacio(c, q.sala) ? q.sala : '';
    let disp = null;
    if (sel) {
      try { disp = await salas.disponibilidad(c, { espacio: sel, horas: q.horas, desde: q.fecha, dias: 14 }); }
      catch (e) { console.error('[salas]', e.message); error ||= 'No pudimos cargar los horarios. Intenta en unos minutos.'; }
    }
    return V.salasPage(c, { cfg, sel, horas: disp?.horas || Number(q.horas) || cfg.min_horas, personas: q.personas || '', fecha: q.fecha || '', disp, form, error });
  };
  const qSala = (src) => ({ sala: String(src.sala || '').slice(0, 40), horas: String(src.horas || ''), personas: String(src.personas || '').slice(0, 3), fecha: String(src.fecha || '').slice(0, 10) });
  app.get('/salas/:slug', async (req, res) => {
    const s = salasClient(req, res); if (!s) return;
    res.send(await salasView(s.c, s.cfg, qSala(req.query)));
  });
  app.post('/salas/:slug', async (req, res) => {
    const s = salasClient(req, res); if (!s) return;
    const q = qSala(req.body);
    const form = { inicio: String(req.body.inicio || ''), nombre: String(req.body.nombre || '').trim().slice(0, 80), telefono: String(req.body.telefono || '').trim().slice(0, 20), correo: String(req.body.correo || '').trim().slice(0, 120), empresa: String(req.body.empresa || '').trim().slice(0, 120) };
    if (req.body.sitio) return res.status(400).send('Solicitud no válida');
    const digits = form.telefono.replace(/\D/g, '');
    if (!form.nombre || digits.length < 8 || digits.length > 15) return res.status(400).send(await salasView(s.c, s.cfg, q, form, 'Escribe tu nombre y un número de WhatsApp válido.'));
    if (form.correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.correo)) return res.status(400).send(await salasView(s.c, s.cfg, q, form, 'Revisa tu correo.'));
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    if (salaLimitada(ip)) return res.status(429).send(await salasView(s.c, s.cfg, q, form, 'Demasiados intentos. Intenta más tarde o escríbenos por WhatsApp.'));
    try {
      const r = await reservarSala(s.c, { espacio: q.sala, inicio: form.inicio, horas: q.horas, personas: q.personas, ...form, telefono: `+${digits.length === 10 ? `52${digits}` : digits}`, origen: 'web' });
      res.send(V.salasDone(s.c, r, s.cfg));
    } catch (e) {
      const msg = e instanceof salas.Ocupado ? e.message : 'No pudimos apartar la sala. Intenta de nuevo en unos minutos.';
      if (!(e instanceof salas.Ocupado)) console.error('[salas]', e.message);
      res.status(409).send(await salasView(s.c, s.cfg, q, { ...form, inicio: '' }, msg));
    }
  });

  // ------------------------------------------------------------ portal del cliente
  const portal = express.Router({ mergeParams: true });
  portal.use((req, res, next) => {
    req.client = db.getClientByToken(req.params.token);
    if (!req.client) return res.status(404).send('Enlace no válido');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Robots-Tag', 'noindex');
    next();
  });
  portal.get('/', async (req, res) => {
    const posts = await withTikTokInfo(req.client, db.listPosts({ clientId: req.client.id, limit: 100 }).filter((p) => !['rechazado', 'error_generacion'].includes(p.status)));
    res.send(V.portalPage(req.client, posts, req.params.token, String(req.query.t || '')));
  });
  portal.get('/reporte', (req, res) => {
    const mes = /^\d{4}-\d{2}$/.test(req.query.mes || '') ? req.query.mes : metricas.mesAnterior();
    res.send(reportePage(req.client, metricas.resumenMes(req.client, mes), { base: `/p/${req.params.token}/reporte?`, meses: metricas.ultimosMeses(), publico: true }));
  });
  portal.param('pid', (req, res, next, id) => {
    req.post = db.getPost(Number(id));
    return req.post && req.post.client_id === req.client.id ? next() : res.status(404).send('Post no encontrado');
  });
  postActions(portal, (req) => `/p/${req.params.token}#post-${req.post.id}`);
  app.use('/p/:token', portal);

  // Error genérico legible.
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(400).send(`<p style="font-family:system-ui;padding:24px">${String(err.message).replace(/</g, '&lt;')}</p><p style="font-family:system-ui;padding:0 24px"><a href="javascript:history.back()">Volver</a></p>`);
  });
  return app;

  // Acciones sobre un post (las comparten admin y portal).
  // Conversación de un lead: ver, responder a mano y tomar/devolver el control (admin y cliente).
  function chatRoutes(router, base, { app = false, prefix = '' } = {}) {
    const leadDe = (req, res) => { const l = db.getLead(req.client.id, Number(req.params.leadId)); if (!l) res.status(404).send('Lead no encontrado'); return l; };
    const ver = async (req, res, extra = {}) => {
      const lead = leadDe(req, res); if (!lead) return;
      let estado = null;
      if (agente.agenteConfigurado(req.client)) estado = await agente.llamarAgente(req.client, 'POST', '/estado', agente.identidad(lead), { timeout: 4000 }).catch(() => null);
      const b = `${base(req)}/leads/${lead.id}`;
      const dcfg = docs.ajustes(req.client);
      const tarjetaDocs = dcfg.activo ? documentosCard({ docs: docs.listar(req.client.id, lead.id), faltan: docs.faltantes(req.client, lead.id), requeridos: dcfg.requeridos, base: b }) : '';
      // Ventana de 24 h cerrada: se ofrecen las plantillas aprobadas que el panel sabe llenar (solo texto en el cuerpo).
      let plantillasChat = null;
      if (estado?.ventana_abierta === false && lead.telefono) plantillasChat = await difusion.plantillasParaChat(req.client).catch(() => null);
      const opts = { rapidas: Array.isArray(req.client.config?.respuestas_rapidas) ? req.client.config.respuestas_rapidas : [], docs: docs.listar(req.client.id, lead.id), base: b, ultimo: db.ultimosMensajes(req.client.id)[lead.id] || null, puedeResponder: agente.agenteConfigurado(req.client) || (correo.esCorreo(lead) && !!correo.cuenta(req.client)?.usuario), estado, plantillas: plantillasChat, primerNombre: String(lead.nombre || '').trim().split(/\s+/)[0] || '', traspaso: traspasos.ajustes(req.client).activo ? traspasos.abierto(req.client.id, lead.id) : null, ficha: html`${fichaLead(req.client, lead, { base: b, asesores: embudo.asesores(req.client), etiquetas: embudo.etiquetasMarca(req.client) })}${tarjetaDocs}`, ...extra };
      res.status(extra.error ? 400 : 200).send(app ? V.appChatPage(req.client, lead, db.leadMessages(lead.id), opts) : V.leadChatPage(req.client, lead, db.leadMessages(lead.id), opts));
    };
    router.get(`${prefix}/leads/:leadId/chat`, (req, res) => ver(req, res));
    // Descargar un documento que mandó el contacto (solo de su marca).
    router.get(`${prefix}/leads/:leadId/documentos/:docId`, (req, res) => {
      const x = docs.obtener(req.client.id, req.params.docId);
      if (!x || x.lead_id !== Number(req.params.leadId) || !fs.existsSync(x.ruta)) return res.status(404).send('Documento no encontrado');
      seg.auditar(req, 'documento_descargado', `${req.client.nombre}: ${x.nombre}`);
      res.set('Content-Type', x.mime || 'application/octet-stream');
      res.set('Content-Disposition', `${!req.query.descargar && /^(application\/pdf|image\/|audio\/|video\/)/.test(x.mime || '') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(x.nombre)}`);
      res.set('X-Content-Type-Options', 'nosniff');
      res.sendFile(x.ruta);
    });
    // Escuchar la grabación de una llamada del agente de voz (solo de su marca).
    router.get(`${prefix}/llamadas/:llId/grabacion`, (req, res) => {
      if (app && !plan.tiene(req.client, 'llamadas')) return res.status(404).send('No encontrada');
      const x = llamadas.grabacion(req.client.id, req.params.llId);
      if (!x) return res.status(404).send('Grabación no encontrada');
      seg.auditar(req, 'grabacion_escuchada', `${req.client.nombre}: llamada ${x.id}`);
      res.set('Content-Type', x.grabacion_mime || 'audio/wav');
      res.set('Content-Disposition', `${req.query.descargar ? 'attachment' : 'inline'}; filename="llamada-${x.id}-${String(x.inicio).slice(0, 10)}${path.extname(x.grabacion_ruta)}"`);
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'private, no-store');
      res.sendFile(x.grabacion_ruta);
    });
    router.get(`${prefix}/leads/:leadId/chat.json`, (req, res) => {
      const lead = db.getLead(req.client.id, Number(req.params.leadId));
      if (!lead) return res.status(404).json({});
      res.json({ html: V.chatBurbujas(db.leadMessages(lead.id), { docs: docs.listar(req.client.id, lead.id), base: `${base(req)}/leads/${lead.id}` }), control: lead.control });
    });
    // Archivo adjunto (PDF, imagen, Word, Excel…): se guarda en /media con nombre imposible de adivinar y WhatsApp lo baja de ahí.
    const TIPOS_ADJ = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/msword': '.doc',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx', 'application/vnd.ms-excel': '.xls',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx', 'application/vnd.ms-powerpoint': '.ppt',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx' };
    const subirAdjunto = multer({ storage: multer.memoryStorage(), limits: { fileSize: 16 * 1024 * 1024 }, fileFilter: (_r, f, cb) => (TIPOS_ADJ[f.mimetype] ? cb(null, true) : cb(new Error('Ese tipo de archivo no se puede mandar. Usa PDF, imagen, Word, Excel o PowerPoint.'))) });
    router.post(`${prefix}/leads/:leadId/responder`, (req, res, next) => subirAdjunto.single('archivo')(req, res, (e) => (e ? ver(req, res, { error: /large/i.test(e.message) ? 'El archivo pesa más de 16 MB.' : e.message, borrador: String(req.body?.texto || '') }) : next())), async (req, res) => {
      const lead = leadDe(req, res); if (!lead) return;
      const texto = String(req.body.texto || '').trim().slice(0, 4000);
      if (req.file) {
        if (correo.esCorreo(lead)) return ver(req, res, { error: 'Por correo todavía no se pueden mandar archivos desde aquí.', borrador: texto });
        const autor = req.sesion?.user?.nombre || 'Equipo Kuper';
        const orig = String(req.file.originalname || 'archivo'), utf = Buffer.from(orig, 'latin1').toString('utf8'); // multer lo lee como latin1
        const nombre = path.basename(utf.includes('\uFFFD') ? orig : utf).replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 100) || `archivo${TIPOS_ADJ[req.file.mimetype]}`;
        const archivo = `adjunto-${Date.now()}-${randomToken(12)}${TIPOS_ADJ[req.file.mimetype]}`;
        fs.mkdirSync(mediaDir(), { recursive: true });
        fs.writeFileSync(path.join(mediaDir(), archivo), req.file.buffer);
        try {
          const r = await agente.llamarAgente(req.client, 'POST', '/enviar', { ...agente.identidad(lead), texto, autor, archivo: { url: mediaUrl(archivo), tipo: /^image\//.test(req.file.mimetype) ? 'image' : 'document', nombre } }, { timeout: 30000 });
          if (r.archivo !== true) throw new Error('Tu agente todavía no sabe mandar archivos (se mandó solo el texto). Pide a Kuper que lo actualice.');
          db.upsertLead(req.client.id, { ...agente.identidad(lead), control: 'humano' });
          db.logEvent({ clientId: req.client.id, tipo: 'archivo_enviado', detalle: `${autor} → ${lead.nombre || lead.telefono || lead.usuario}: ${nombre}` });
          return res.redirect(`${base(req)}/leads/${lead.id}/chat#responder`);
        } catch (e) { return ver(req, res, { error: e.message, borrador: texto }); }
      }
      if (!texto) return res.redirect(`${base(req)}/leads/${lead.id}/chat#responder`);
      const autor = req.sesion?.user?.nombre || 'Equipo Kuper';
      try {
        if (correo.esCorreo(lead)) { // llegó por correo: se contesta por correo, en el mismo hilo
          await correo.responderLead(req.client, lead, texto, autor);
          db.upsertLead(req.client.id, { email: lead.email, control: 'humano' });
          return res.redirect(`${base(req)}/leads/${lead.id}/chat#responder`);
        }
        await agente.llamarAgente(req.client, 'POST', '/enviar', { ...agente.identidad(lead), texto, autor });
        db.upsertLead(req.client.id, { ...agente.identidad(lead), control: 'humano' });
        db.logEvent({ clientId: req.client.id, tipo: 'respuesta_manual', detalle: `${autor} → ${lead.nombre || lead.telefono || lead.usuario}` });
        res.redirect(`${base(req)}/leads/${lead.id}/chat#responder`);
      } catch (e) { await ver(req, res, { error: e.message, borrador: texto }); }
    });
    // Plantilla aprobada a este lead (cuando ya pasaron 24 h y WhatsApp no deja escribir texto libre). Tiene costo de Meta.
    router.post(`${prefix}/leads/:leadId/plantilla`, async (req, res) => {
      const lead = leadDe(req, res); if (!lead) return;
      const tel = String(lead.telefono || '').replace(/\D/g, '');
      const [plantilla, idioma] = String(req.body?.plantilla || '').split('|');
      if (tel.length < 10) return ver(req, res, { error: 'Este lead no tiene teléfono de WhatsApp.' });
      if (!/^[a-z0-9_]+$/.test(plantilla || '') || !/^[A-Za-z_]{2,10}$/.test(idioma || '')) return ver(req, res, { error: 'Elige una plantilla.' });
      const vals = [].concat(req.body?.v ?? []).map((x) => String(x || '').trim().slice(0, 60));
      const autor = req.sesion?.user?.nombre || 'Equipo Kuper';
      try {
        const p = (await difusion.plantillasParaChat(req.client) || []).find((x) => x.nombre === plantilla && x.idioma === idioma);
        if (!p) throw new Error('Esa plantilla ya no está aprobada o no se puede mandar desde el chat.');
        const usados = vals.slice(0, p.vars_cuerpo);
        if (usados.length < p.vars_cuerpo || usados.some((x) => !x)) throw new Error(`Llena los ${p.vars_cuerpo} dato(s) de la plantilla.`);
        await difusion.enviarPlantilla(req.client, { telefono: tel.length === 10 ? `52${tel}` : tel, plantilla, idioma, vals: usados, texto: difusion.render(p.cuerpo, usados), leadId: lead.id, autor });
        db.upsertLead(req.client.id, { ...agente.identidad(lead), control: 'humano' });
        db.logEvent({ clientId: req.client.id, tipo: 'plantilla_chat', detalle: `${autor} → ${lead.nombre || tel}: ${plantilla}` });
        res.redirect(`${base(req)}/leads/${lead.id}/chat#responder`);
      } catch (e) { await ver(req, res, { error: e.message }); }
    });
    // Ayuda de IA para quien contesta: sugerir, resumir, traducir (solo propone texto).
    router.post(`${prefix}/leads/:leadId/ia`, express.json({ limit: '40kb' }), async (req, res) => {
      const lead = db.getLead(req.client.id, Number(req.params.leadId));
      if (!lead) return res.status(404).json({ error: 'Lead no encontrado' });
      try { res.json(await copiloto.ayudar(req.client, lead, String(req.body?.accion || ''), req.body?.texto)); }
      catch (e) { res.status(/límite|no válida|todavía no/.test(e.message) ? 400 : 502).json({ error: /límite|no válida|todavía no/.test(e.message) ? e.message : 'La IA no respondió. Intenta de nuevo.' }); }
    });
    router.post(`${prefix}/leads/:leadId/ficha`, async (req, res) => {
      const lead = leadDe(req, res); if (!lead) return;
      try {
        embudo.guardarFicha(req.client, lead.id, req.body || {});
        db.logEvent({ clientId: req.client.id, tipo: 'ficha_lead', detalle: `${req.sesion?.user?.nombre || 'Kuper'} · ${lead.nombre || lead.telefono || lead.usuario || lead.id}` });
        await ver(req, res, { ok: 'Datos guardados.' });
      } catch (e) { await ver(req, res, { error: e.message }); }
    });
    // Foto del contacto (WhatsApp no comparte la foto de perfil: se sube a mano).
    const subirFoto = multer({ storage: multer.diskStorage({ destination: mediaDir(), filename: (_r, f, cb) => cb(null, `contacto-${Date.now()}-${randomToken(8)}${({ 'image/png': '.png', 'image/webp': '.webp' })[f.mimetype] || '.jpg'}`) }),
      limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_r, f, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(f.mimetype)) });
    router.post(`${prefix}/leads/:leadId/foto`, (req, res, next) => subirFoto.single('foto')(req, res, (e) => (e ? ver(req, res, { error: e.message.includes('large') ? 'La foto pesa más de 5 MB.' : e.message }) : next())), async (req, res) => {
      const lead = leadDe(req, res); if (!lead) return;
      if (req.body.quitar !== '1' && !req.file) return ver(req, res, { error: 'Elige una foto JPG, PNG o WEBP.' });
      if (lead.foto) fs.rm(path.join(mediaDir(), path.basename(lead.foto)), { force: true }, () => {});
      db.getDb().prepare('UPDATE leads SET foto = ? WHERE id = ?').run(req.file ? req.file.filename : null, lead.id);
      res.redirect(`${base(req)}/leads/${lead.id}/chat`);
    });
    // Respuestas rápidas (mensajes predeterminados de la marca): bloques separados por una línea "---"; la 1a línea es el nombre.
    router.post(`${prefix}/leads/:leadId/rapidas`, (req, res) => {
      const lead = leadDe(req, res); if (!lead) return;
      const lista = String(req.body?.rapidas || '').replace(/\r/g, '').split(/\n\s*-{3,}\s*\n/).map((bl) => bl.trim()).filter(Boolean).slice(0, 60).map((bl) => {
        const [titulo, ...resto] = bl.split('\n');
        return { titulo: titulo.trim().slice(0, 60), texto: (resto.join('\n').trim() || titulo.trim()).slice(0, 2000) };
      });
      db.updateClient(req.client.id, { config: { ...req.client.config, respuestas_rapidas: lista } });
      db.logEvent({ clientId: req.client.id, tipo: 'respuestas_rapidas', detalle: `${req.sesion?.user?.nombre || 'Kuper'}: ${lista.length} respuestas` });
      res.redirect(`${base(req)}/leads/${lead.id}/chat`);
    });
    // "Marcar como contestado": la conversación ya terminó; deja de salir como no contestada hasta que el contacto vuelva a escribir.
    router.post(`${prefix}/leads/:leadId/contestado`, (req, res) => {
      const lead = leadDe(req, res); if (!lead) return;
      db.marcarContestado(req.client.id, lead.id);
      db.logEvent({ clientId: req.client.id, tipo: 'lead_contestado', detalle: `${req.sesion?.user?.nombre || 'Kuper'}: ${lead.nombre || lead.telefono || lead.usuario || lead.id}` });
      // De la lista se regresa a la misma vista (con sus filtros); del chat, al chat.
      let atras = null;
      try { const u = new URL(String(req.get('referer') || ''), 'http://x'); if (/\/leads$/.test(u.pathname)) atras = u.pathname + u.search; } catch { /* sin referer */ }
      res.redirect(req.body?.volver === 'lista' ? (atras || `${base(req)}/leads`) : `${base(req)}/leads/${lead.id}/chat`);
    });
    // "Ya lo atendí": cierra el traspaso del agente (p. ej. se le llamó por teléfono) para que dejen de llegar recordatorios.
    router.post(`${prefix}/leads/:leadId/traspaso/cerrar`, (req, res) => {
      const lead = leadDe(req, res); if (!lead) return;
      if (traspasos.cerrar(req.client.id, lead.id, 'a_mano')) db.logEvent({ clientId: req.client.id, tipo: 'traspaso_cerrado', detalle: `${req.sesion?.user?.nombre || 'Kuper'}: ${lead.nombre || lead.telefono || lead.usuario || lead.id}` });
      res.redirect(req.body?.volver === 'equipo' ? `${base(req)}/equipo` : `${base(req)}/leads/${lead.id}/chat`);
    });
    router.post(`${prefix}/leads/:leadId/control`, async (req, res) => {
      const lead = leadDe(req, res); if (!lead) return;
      const humano = req.body.humano === '1';
      try {
        await agente.llamarAgente(req.client, 'POST', '/control', { ...agente.identidad(lead), humano });
        db.upsertLead(req.client.id, { ...agente.identidad(lead), control: humano ? 'humano' : 'bot' });
        res.redirect(`${base(req)}/leads/${lead.id}/chat`);
      } catch (e) { await ver(req, res, { error: e.message }); }
    });
  }

  // Embudo de ventas y analítica (admin y cliente).
  function embudoRoutes(router, base, { app = false, prefix = '' } = {}) {
    const leadsDe = (c) => db.listLeads(c.id, { limit: 20000 });
    const verEmbudo = (req, res, extra = {}) => {
      const f = (k, n = 40) => String(req.query[k] || '').slice(0, n);
      const opts = { asesores: embudo.asesores(req.client), embudo: f('e'), ultimos: db.ultimosMensajes(req.client.id), importar: !app,
        filtros: { q: f('q', 80), asesor: f('asesor'), pais: f('pais', 30), prioridad: f('prioridad', 12), canal: f('canal'), estatus: f('estatus'), mensajes: f('mensajes'), fecha: f('fecha'), desde: f('desde', 10), hasta: f('hasta', 10), etapa: f('etapa', 60), t: f('t', 80) },
        enChats: req.query.t ? db.buscarEnChats(req.client.id, f('t', 80)) : null,
        vista: f('vista') === 'extendida' ? 'extendida' : 'compacta', ...extra };
      res.status(extra.error ? 400 : 200).send(app ? V.appEmbudoPage(req.client, leadsDe(req.client), opts) : V.adminEmbudoPage(req.client, leadsDe(req.client), opts));
    };
    router.get(`${prefix}/embudo`, (req, res) => verEmbudo(req, res, { aviso: req.query.importados ? `Listo: ${Number(req.query.importados).toLocaleString('es-MX')} contactos importados.`
      : req.query.nuevo ? 'Lead agregado.' : req.query.existe ? 'Ese contacto ya existía: lo moví a la etapa que elegiste.' : req.query.ok ? 'Etapas guardadas.' : '' }));
    router.post(`${prefix}/embudo/resultado`, (req, res) => {
      try {
        const l = embudo.marcarResultado(req.client, Number(req.body.lead), String(req.body.resultado || ''), req.body.valor, { mover: req.body.mover !== '0' });
        if (req.body.resultado === 'vendido') atribucion.venta(req.client, l, { valor: l.valor || 0 }).catch(() => {}); // a Meta: qué anuncio vendió
        if (['vendido', 'resuelto'].includes(req.body.resultado)) equipo.enviarEncuesta(req.client, l).catch((e) => db.logEvent({ clientId: req.client.id, tipo: 'csat_error', detalle: e.message }));
        db.logEvent({ clientId: req.client.id, tipo: 'resultado_lead', detalle: `${l.nombre || l.telefono || l.id}: ${req.body.resultado}${l.valor ? ` $${l.valor}` : ''}` });
        res.json({ ok: true, etapa: l.etapa });
      } catch (e) { res.status(400).json({ error: e.message }); }
    });
    // Cambiar de lugar un embudo (el primero recibe los leads nuevos).
    router.post(`${prefix}/embudo/orden`, (req, res) => {
      try { embudo.moverEmbudo(req.client, String(req.body.embudo || ''), Number(req.body.dir) || 1); res.redirect(`${base(req)}/embudo?e=${encodeURIComponent(String(req.body.embudo || ''))}`); }
      catch (e) { verEmbudo(req, res, { error: e.message }); }
    });
    // Menú de cada columna (renombrar, agregar etapa, tipo, estancado, al entrar, eliminar).
    router.post(`${prefix}/embudo/etapa`, (req, res) => {
      try {
        const b = req.body || {};
        embudo.editarEtapa(req.client, String(b.embudo || ''), String(b.etapa || ''), String(b.accion || ''), b.valor);
        db.logEvent({ clientId: req.client.id, tipo: 'embudo_etapa', detalle: `${b.accion} ${b.etapa}${b.valor ? `: ${String(b.valor).slice(0, 40)}` : ''}` });
        res.json({ ok: true });
      } catch (e) { res.status(400).json({ error: e.message }); }
    });
    // Varios leads a la vez (seleccionar leads).
    router.post(`${prefix}/embudo/masivo`, (req, res) => {
      try { res.json({ ok: true, n: embudo.accionMasiva(req.client, String(req.body.ids || '').split(','), req.body || {}) }); }
      catch (e) { res.status(400).json({ error: e.message }); }
    });
    // Agregar un lead a mano (nombre, teléfono con lada y a qué embudo/etapa).
    router.post(`${prefix}/embudo/nuevo`, (req, res) => {
      try {
        const r = embudo.agregarLead(req.client, req.body || {}, req.sesion?.user?.nombre || 'Kuper');
        res.redirect(`${base(req)}/embudo?e=${encodeURIComponent(r.embudo)}&${r.existia ? 'existe' : 'nuevo'}=1`);
      } catch (e) { verEmbudo(req, res, { error: e.message, aviso: '' }); }
    });
    router.post(`${prefix}/embudo/mover`, (req, res) => {
      try { const l = embudo.moverLead(req.client, Number(req.body.lead), String(req.body.etapa || ''), req.body.embudo ? String(req.body.embudo) : undefined); res.json({ ok: true, etapa: l.etapa }); }
      catch (e) { res.status(400).json({ error: e.message }); }
    });
    router.post(`${prefix}/embudo/etapas`, (req, res) => {
      try {
        const lista = embudo.parseEmbudos(req.body.etapas, embudo.embudos(req.client));
        const { embudo: _viejo, ...resto } = req.client.config;
        db.updateClient(req.client.id, { config: { ...resto, embudos: lista } });
        db.logEvent({ clientId: req.client.id, tipo: 'embudo_etapas', detalle: lista.map((e) => `${e.nombre}: ${e.etapas.map((x) => x.nombre).join(' › ')}`).join(' | ') });
        res.redirect(`${base(req)}/embudo?ok=1`);
      } catch (e) { res.status(400).send(`<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif">${String(e.message).replace(/</g, '&lt;')} <a href="${base(req)}/embudo">Volver</a></p>`); }
    });
    router.get(`${prefix}/analitica`, (req, res) => {
      const q = (k, n = 12) => String(req.query[k] || '').slice(0, n);
      const a = embudo.analitica(req.client, { rango: q('rango') || q('dias'), desde: q('desde'), hasta: q('hasta'), asesor: q('asesor') });
      a.listaAsesores = embudo.asesores(req.client);
      a.temasIA = temasIA.ultimo(req.client); a.aviso = String(req.query.aviso || '').slice(0, 200);
      res.send(app ? V.appAnaliticaPage(req.client, a) : V.adminAnaliticaPage(req.client, a));
    });
    const volver = (req, res, txt) => res.redirect(`${base(req)}/analitica?aviso=${encodeURIComponent(txt)}`);
    router.post(`${prefix}/analitica/temas-ia`, async (req, res) => {
      try {
        const r = await temasIA.analizar(req.client, { forzar: !app && !!req.sesion?.admin, autor: req.sesion?.user?.nombre || 'Kuper' });
        volver(req, res, `Listo: ${r.temas.length} temas y ${r.sugerencias.length} sugerencias.`);
      } catch (e) { volver(req, res, /muy pocas|hace poco/.test(e.message) ? e.message : 'No se pudo analizar en este momento. Intenta de nuevo.'); }
    });
    router.post(`${prefix}/analitica/sugerencia`, (req, res) => {
      try { temasIA.agregarSugerencia(req.client, req.body.i, req.body.texto, req.sesion?.user?.nombre || 'Kuper'); pruebasAgente.programar(req.client); volver(req, res, 'Listo: tu agente ya lo sabe (en unos minutos lo usa).'); }
      catch (e) { volver(req, res, e.message); }
    });
  }

  // Agente de comentarios (admin y cliente): ajustes, pausa, aprobar o descartar respuestas.
  function comentariosRoutes(router, base, { app = false, prefix = '' } = {}) {
    const autor = (req) => req.sesion?.user?.nombre || 'Kuper';
    const vista = (req, res, extra = {}) => {
      const f = String(req.query.f || '');
      const meta = db.clientCredentials(req.client).meta || {};
      const todos = comentarios.listar(req.client.id, { status: ['por_aprobar', 'oculto'].includes(f) ? f : '', limit: 150 });
      const lista = ['queja', 'compra'].includes(f) ? todos.filter((c) => c.intencion === f) : todos;
      res.status(extra.error ? 400 : 200).send(V.comentariosPage(req.client, { lista, resumen: comentarios.resumen(req.client.id), aj: comentarios.ajustes(req.client), base: base(req), app, filtro: f,
        credsOk: Boolean(meta.page_token && (meta.page_id || meta.ig_user_id)), ESTADOS: comentarios.ESTADOS, INTENCIONES: comentarios.INTENCIONES,
        ok: req.query.ok ? { ajustes: 'Ajustes guardados.', pausa: 'Listo.', aprobado: 'Respuesta enviada.', descartado: 'Descartado.', revisado: `Revisado: ${Number(req.query.n) || 0} comentarios nuevos.` }[req.query.ok] || '' : '', ...extra }));
    };
    const cfg = (req, cambios) => {
      db.updateClient(req.client.id, { config: { ...req.client.config, comentarios: { ...comentarios.ajustes(req.client), ...cambios } } });
      pipe.resetComentariosPausa(req.client.id);
    };
    router.get(`${prefix}/comentarios`, (req, res) => vista(req, res));
    router.post(`${prefix}/comentarios/ajustes`, (req, res) => {
      const b = req.body || {};
      const si = (k) => b[k] === '1';
      cfg(req, { activo: si('activo'), instagram: si('instagram'), facebook: si('facebook'), anuncios: si('anuncios'), publico: si('publico'), dm: si('dm'), ocultar: si('ocultar'), revision: si('revision'),
        instrucciones: String(b.instrucciones || '').trim().slice(0, 2000) });
      db.logEvent({ clientId: req.client.id, tipo: 'comentarios_ajustes', detalle: `${autor(req)}: ${si('activo') ? 'activo' : 'apagado'}${si('revision') ? ', con revisión' : ''}` });
      seg.auditar(req, 'comentarios_ajustes', req.client.nombre);
      res.redirect(`${base(req)}/comentarios?ok=ajustes`);
    });
    router.post(`${prefix}/comentarios/pausa`, (req, res) => {
      const pausado = req.body.pausado === '1';
      cfg(req, { pausado });
      db.logEvent({ clientId: req.client.id, tipo: pausado ? 'comentarios_pausados' : 'comentarios_reanudados', detalle: autor(req) });
      seg.auditar(req, pausado ? 'comentarios_pausados' : 'comentarios_reanudados', req.client.nombre);
      res.redirect(`${base(req)}/comentarios?ok=pausa`);
    });
    router.post(`${prefix}/comentarios/revisar`, async (req, res) => {
      try { const r = await comentarios.revisar(req.client); if (r.error) return vista(req, res, { error: `Revisado: ${r.nuevos || 0} comentarios nuevos, pero no se pudo leer ${r.error}` }); res.redirect(`${base(req)}/comentarios?ok=revisado&n=${r.nuevos || 0}`); }
      catch (e) { vista(req, res, { error: `No se pudieron revisar los comentarios: ${e.message}` }); }
    });
    router.post(`${prefix}/comentarios/:comId/aprobar`, async (req, res) => {
      try {
        const st = await comentarios.aprobar(req.client, req.params.comId, { publica: req.body.publica, dm: req.body.dm, autor: autor(req) });
        if (st === 'error') return vista(req, res, { error: 'Meta no aceptó la respuesta. Revisa el error en el comentario.' });
        res.redirect(`${base(req)}/comentarios?ok=aprobado`);
      } catch (e) { vista(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/comentarios/:comId/descartar`, (req, res) => {
      try { comentarios.descartar(req.client, req.params.comId, autor(req)); res.redirect(`${base(req)}/comentarios?ok=descartado&f=por_aprobar`); }
      catch (e) { vista(req, res, { error: e.message }); }
    });
  }

  // Asistente del panel: preguntas en español sobre los datos de la marca (solo lectura).
  function asistenteRoutes(router, base, { app = false, prefix = '' } = {}) {
    router.get(`${prefix}/asistente`, (req, res) => res.send(V.asistentePage(req.client, { base: base(req), app })));
    router.post(`${prefix}/asistente/preguntar`, express.json({ limit: '40kb' }), async (req, res) => {
      try {
        const r = await asistente.preguntar(req.client, req.sesion?.user, req.body?.pregunta, req.body?.historial);
        res.json({ ...r, leads: r.leads.map((l) => ({ ...l, url: `${base(req)}/leads/${l.id}/chat` })) });
      } catch (e) { res.status(/preguntas hoy|Escribe/.test(e.message) ? 400 : 502).json({ error: /preguntas hoy|Escribe/.test(e.message) ? e.message : 'No pude contestar en este momento. Intenta de nuevo.' }); }
    });
    // La persona confirmó lo que propuso el asistente (mover, asignar, etiquetar, campaña…).
    router.post(`${prefix}/asistente/accion`, express.json({ limit: '40kb' }), (req, res) => {
      try {
        const r = asistente.ejecutar(req.client, req.sesion?.user, req.body?.accion);
        seg.auditar(req, 'asistente_accion', `${req.client.nombre}: ${req.body?.accion?.tipo}`);
        res.json({ mensaje: r.mensaje, url: r.url ? `${base(req)}/${r.url}` : '' });
      } catch (e) { res.status(400).json({ error: e.message }); }
    });
  }

  // Equipo: rendimiento por asesor, reparto automático, alertas de espera y encuesta de satisfacción.
  function equipoRoutes(router, base, { app = false, prefix = '' } = {}) {
    const vista = (req, res, extra = {}) => res.status(extra.error ? 400 : 200).send(V.equipoPage(req.client, { aj: equipo.ajustes(req.client), filas: equipo.rendimiento(req.client),
      esperando: equipo.esperandoAhora(req.client), csat: equipo.resumenCsat(req.client.id), REPARTOS: equipo.REPARTOS, yo: req.sesion?.user || null, base: base(req), app,
      traspasos: traspasos.ajustes(req.client).activo ? traspasos.abiertos(req.client.id) : [], tras: traspasos.ajustes(req.client), celulares: traspasos.celulares(req.client.id), resumen: resumenDiario.ajustes(req.client),
      ok: { ajustes: 'Guardado.', disponible: 'Listo.', celular: 'Celular guardado.' }[req.query.ok] || '', ...extra }));
    router.get(`${prefix}/equipo`, (req, res) => vista(req, res));
    router.post(`${prefix}/equipo/ajustes`, (req, res) => {
      const b = req.body || {};
      db.updateClient(req.client.id, { config: { ...req.client.config, equipo: { reparto: equipo.REPARTOS[b.reparto] ? b.reparto : 'no', sla_min: Number(b.sla_min) || 15, alertas: b.alertas === '1',
        ...(b.bot_pendiente === '1' ? { bot_pendiente_desde: req.client.config.equipo?.bot_pendiente_desde || new Date().toISOString().replace('T', ' ').slice(0, 19) } : {}),
        csat: { activo: b.csat_activo === '1', plantilla: String(b.csat_plantilla || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 120), idioma: String(b.csat_idioma || 'es_MX').slice(0, 10),
          texto: String(b.csat_texto || '').trim().slice(0, 500) || undefined }, traspasos: traspasos.guardar(req.client, b) } } });
      seg.auditar(req, 'equipo_ajustes', req.client.nombre);
      res.redirect(`${base(req)}/equipo?ok=ajustes`);
    });
    // Resumen de la mañana: ajustes, ver el último, armarlo ahora y mandar una prueba.
    const verResumen = (req, res, extra = {}) => res.status(extra.error ? 400 : 200).send(V.resumenDiarioPage(req.client, { r: resumenDiario.ultimo(req.client), aj: resumenDiario.ajustes(req.client), base: base(req), app, ...extra }));
    router.get(`${prefix}/equipo/resumen`, (req, res) => verResumen(req, res));
    router.post(`${prefix}/equipo/resumen`, async (req, res) => {
      const u = resumenDiario.ultimo(req.client), k = `resumen:${req.client.id}`;
      if (enCurso.has(k) || (u && Date.now() - new Date(u.ts) < 60_000 && req.body.accion !== 'enviar')) return verResumen(req, res, { ok: 'Este resumen se acaba de armar.' });
      enCurso.add(k);
      try {
        const r = await resumenDiario.armar(req.client);
        if (req.body.accion !== 'enviar') return verResumen(req, res, { ok: 'Listo, actualizado.' });
        const e = await resumenDiario.enviar(req.client, r);
        verResumen(req, res, { ok: e.correo || e.whatsapp ? `Enviado: ${[e.correo ? 'correo' : '', e.whatsapp ? `WhatsApp a ${e.whatsapp}` : ''].filter(Boolean).join(' y ')}.` : '', error: e.errores.join(' ') });
      } catch (e) { verResumen(req, res, { error: e.message }); } finally { enCurso.delete(k); }
    });
    router.post(`${prefix}/equipo/resumen/ajustes`, (req, res) => {
      resumenDiario.guardar(req.client, req.body || {});
      seg.auditar(req, 'resumen_ajustes', req.client.nombre);
      res.redirect(`${base(req)}/equipo?ok=ajustes`);
    });
    // Celular de cada asesor para los recordatorios de traspaso por WhatsApp (el suyo o, si es admin, el de cualquiera).
    router.post(`${prefix}/equipo/:uid/celular`, (req, res) => {
      const uid = Number(req.params.uid);
      if (!req.sesion?.admin && req.sesion?.user?.id !== uid && req.sesion?.user?.rol !== 'admin') return res.status(403).send('Solo puedes cambiar tu propio celular.');
      traspasos.setCelular(req.client, uid, req.body.celular);
      res.redirect(`${base(req)}/equipo?ok=celular`);
    });
    // Cada asesor marca si está disponible para recibir leads nuevos (el administrador puede hacerlo por cualquiera).
    router.post(`${prefix}/equipo/:uid/disponible`, (req, res) => {
      const uid = Number(req.params.uid);
      if (!req.sesion?.admin && req.sesion?.user?.id !== uid && req.sesion?.user?.rol !== 'admin') return res.status(403).send('Solo puedes cambiar tu propia disponibilidad.');
      equipo.setDisponible(req.client, uid, req.body.disponible === '1');
      res.redirect(`${base(req)}/equipo?ok=disponible`);
    });
  }

  // Cobros por chat (links de pago con la cuenta de la marca) y ventas avisadas a Meta.
  // Carrito abandonado: ajustes, recordatorios y recuperados.
  function carritosRoutes(router, base, { app = false, prefix = '' } = {}) {
    const vista = (req, res, extra = {}) => res.status(extra.error ? 400 : 200).send(V.carritosPage(req.client, { aj: carritos.ajustes(req.client), haySecreto: !!carritos.secreto(req.client),
      lista: carritos.listar(req.client.id), resumen: carritos.resumen(req.client.id), webhook: `${config.publicBaseUrl}/webhooks/carrito/${req.client.slug}/shopify`, api: `${config.publicBaseUrl}/api/${req.client.slug}/carritos`,
      base: base(req), app, ok: req.query.ok ? 'Guardado.' : '', ...extra }));
    router.get(`${prefix}/carritos`, (req, res) => vista(req, res));
    router.post(`${prefix}/carritos/ajustes`, (req, res) => {
      const b = req.body || {}, creds = db.clientCredentials(req.client);
      const pl = (x) => String(x || '').trim().replace(/\s+/g, '_').toLowerCase().slice(0, 120);
      if (b.activo === '1' && !/^[a-z0-9_]+$/.test(pl(b.plantilla))) return vista(req, res, { error: 'Escribe el nombre de la plantilla aprobada de WhatsApp (en minúsculas, sin espacios).' });
      const secretoNuevo = String(b.shopify_secret || '').trim().slice(0, 200);
      db.updateClient(req.client.id, { config: { ...req.client.config, carritos: { activo: b.activo === '1', plantilla: pl(b.plantilla), idioma: String(b.idioma || 'es_MX').slice(0, 10),
        horas: Math.min(48, Math.max(0.25, Number(b.horas) || 1)), segundo: b.segundo === '1', horas2: Math.min(168, Math.max(1, Number(b.horas2) || 24)), plantilla2: pl(b.plantilla2) } },
        credentials: { ...creds, ...(secretoNuevo ? { carritos: { shopify_secret: secretoNuevo } } : {}) } });
      seg.auditar(req, 'carritos_ajustes', req.client.nombre);
      res.redirect(`${base(req)}/carritos?ok=1`);
    });
  }

  // Pedidos por chat: lista de pedidos con su estado, catálogo (a mano, CSV o Shopify) y ajustes.
  function pedidosRoutes(router, base, { app = false, prefix = '' } = {}) {
    const subir = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
    const lista = (req, res, extra = {}) => res.status(extra.error ? 400 : 200).send(V.pedidosPage(req.client, { lista: pedidos.listar(req.client.id, { estado: String(req.query.estado || '') }),
      estado: String(req.query.estado || ''), resumen: pedidos.resumenPedidos(req.client.id), aj: pedidos.ajustes(req.client), cobros: cobros.listo(req.client), base: base(req), app, ok: req.query.ok ? 'Listo.' : '', ...extra }));
    const cat = (req, res, extra = {}) => res.status(extra.error ? 400 : 200).send(V.catalogoPage(req.client, { productos: pedidos.productos(req.client.id, { todos: true }), aj: pedidos.ajustes(req.client),
      api: `${config.publicBaseUrl}/api/${req.client.slug}/catalogo`, fuente: pedidos.fuenteDe(req.client), estadoFuente: pedidos.estadoFuente(req.client.id),
      hayToken: !!db.clientCredentials(req.client).pedidos?.token, secretoWebhook: db.clientCredentials(req.client).pedidos?.webhook_secret || '', base: base(req), app, ok: req.query.ok ? String(req.query.ok).slice(0, 200) : '', ...extra }));
    router.get(`${prefix}/pedidos`, (req, res) => lista(req, res));
    router.post(`${prefix}/pedidos/:pedido/estado`, (req, res) => {
      try { pedidos.cambiarEstado(req.client, req.params.pedido, String(req.body.estado || '')); res.redirect(`${base(req)}/pedidos?ok=1${req.body.volver ? `&estado=${encodeURIComponent(String(req.body.volver).slice(0, 20))}` : ''}`); }
      catch (e) { lista(req, res, { error: e.message }); }
    });
    router.get(`${prefix}/pedidos/catalogo`, (req, res) => cat(req, res));
    router.post(`${prefix}/pedidos/catalogo/producto`, (req, res) => {
      try { const b = req.body || {}; pedidos.guardarProducto(req.client, { id: b.id || undefined, nombre: b.nombre, precio: b.precio, categoria: b.categoria, descripcion: b.descripcion, foto: b.foto, disponible: b.disponible === '1' ? 1 : 0 });
        res.redirect(`${base(req)}/pedidos/catalogo?ok=${encodeURIComponent('Producto guardado.')}`); }
      catch (e) { cat(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/pedidos/catalogo/:prod/borrar`, (req, res) => { pedidos.borrarProducto(req.client, req.params.prod); res.redirect(`${base(req)}/pedidos/catalogo?ok=${encodeURIComponent('Producto borrado.')}`); });
    router.post(`${prefix}/pedidos/catalogo/:prod/disponible`, (req, res) => { pedidos.disponible(req.client, req.params.prod, req.body.si === '1'); res.redirect(`${base(req)}/pedidos/catalogo`); });
    router.post(`${prefix}/pedidos/catalogo/csv`, (req, res, next) => subir.single('archivo')(req, res, (e) => (e ? cat(req, res, { error: e.message }) : next())), (req, res) => {
      try {
        const texto = req.file ? req.file.buffer.toString('utf8') : String(req.body.texto || '');
        if (!texto.trim()) throw new Error('Sube un archivo CSV o pega las filas.');
        const r = pedidos.importarCSV(req.client, texto);
        seg.auditar(req, 'catalogo_csv', `${r.importados} productos`);
        if (r.errores.length) return cat(req, res, { ok: `Se importaron ${r.importados} productos.`, error: r.errores.join(' · ') });
        res.redirect(`${base(req)}/pedidos/catalogo?ok=${encodeURIComponent(`Se importaron ${r.importados} productos.`)}`);
      } catch (e) { cat(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/pedidos/catalogo/shopify`, async (req, res) => {
      try { const r = await pedidos.importarShopify(req.client, String(req.body.tienda || '')); seg.auditar(req, 'catalogo_shopify', `${r.tienda}: ${r.importados}`);
        res.redirect(`${base(req)}/pedidos/catalogo?ok=${encodeURIComponent(`Se importaron ${r.importados} productos de ${r.tienda}.`)}`); }
      catch (e) { cat(req, res, { error: e.message }); }
    });
    // De dónde sale el catálogo (su CRM/ERP, una hoja o Shopify) y a dónde se mandan los pedidos.
    router.post(`${prefix}/pedidos/fuente`, async (req, res) => {
      const b = req.body || {}, creds = db.clientCredentials(req.client), prev = creds.pedidos || {};
      const tipo = pedidos.FUENTES[b.tipo] ? b.tipo : 'panel';
      const url = String(b.url || '').trim().slice(0, 600);
      if (tipo !== 'panel' && !url) return cat(req, res, { error: tipo === 'shopify' ? 'Escribe la dirección de la tienda.' : 'Pega la dirección (https://…) de donde sale tu catálogo.' });
      const webhook = String(b.webhook || '').trim().slice(0, 600);
      if (webhook && !/^https:\/\//.test(webhook)) return cat(req, res, { error: 'La dirección para mandar pedidos debe empezar con https://' });
      const campos = Object.fromEntries(['nombre', 'precio', 'categoria', 'descripcion', 'foto', 'existencias', 'disponible', 'sku'].map((k) => [k, String(b[`campo_${k}`] || '').trim().slice(0, 80)]).filter(([, v]) => /^[\w.\- ]+$/.test(v)));
      const token = String(b.token || '').trim().slice(0, 2000);
      db.updateClient(req.client.id, { config: { ...req.client.config, pedidos: { ...(req.client.config.pedidos || {}), webhook,
        fuente: { tipo, url, lista: String(b.lista || '').trim().slice(0, 120), header: /^[A-Za-z0-9-]{1,40}$/.test(String(b.header || '')) ? b.header : 'Authorization', cada_min: Math.max(5, Math.min(1440, Number(b.cada_min) || 15)), campos } } },
        credentials: { ...creds, pedidos: { ...prev, ...(token ? { token } : {}), ...(b.quitar_token === '1' ? { token: '' } : {}), webhook_secret: prev.webhook_secret || randomToken(24) } } });
      seg.auditar(req, 'pedidos_fuente', `${tipo} ${url.slice(0, 80)}`);
      if (tipo === 'panel') return res.redirect(`${base(req)}/pedidos/catalogo?ok=${encodeURIComponent('Guardado.')}`);
      try { const r = await pedidos.sincronizarFuente(db.getClient(req.client.id)); res.redirect(`${base(req)}/pedidos/catalogo?ok=${encodeURIComponent(`Conectado: ${r.productos} productos.${r.quitados ? ` Se quitaron ${r.quitados} que ya no vienen.` : ''}`)}`); }
      catch (e) { req.client = db.getClient(req.client.id); cat(req, res, { error: `Se guardó, pero no pude leer el catálogo: ${e.message}` }); }
    });
    router.post(`${prefix}/pedidos/fuente/sincronizar`, async (req, res) => {
      try { const r = await pedidos.sincronizarFuente(req.client); res.redirect(`${base(req)}/pedidos/catalogo?ok=${encodeURIComponent(`Actualizado: ${r.productos} productos.`)}`); }
      catch (e) { cat(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/pedidos/ajustes`, (req, res) => {
      const b = req.body || {};
      const sugerencias = String(b.sugerencias || '').split(/\r?\n/).map((l) => l.split(/\s*(?:->|→|=>|>)\s*/)).filter((x) => x.length === 2 && x[0].trim() && x[1].trim())
        .slice(0, 20).map(([si, ofrece]) => ({ si: si.trim().slice(0, 60), ofrece: ofrece.trim().slice(0, 60) }));
      db.updateClient(req.client.id, { config: { ...req.client.config, pedidos: { ...(req.client.config.pedidos || {}), activo: b.activo === '1', envio: Math.max(0, Math.min(5000, Number(b.envio) || 0)), minimo: Math.max(0, Math.min(100000, Number(b.minimo) || 0)),
        entrega: ['ambos', 'domicilio', 'recoger'].includes(b.entrega) ? b.entrega : 'ambos', sugerencias } } });
      seg.auditar(req, 'pedidos_ajustes', req.client.nombre);
      res.redirect(`${base(req)}/pedidos/catalogo?ok=${encodeURIComponent('Ajustes guardados.')}`);
    });
  }

  // Anuncios: qué anuncio de Meta vende (gasto vs leads y ventas), recomendaciones de la IA y públicos para Meta.
  function anunciosRoutes(router, base, { app = false, prefix = '' } = {}) {
    const OK = { cuenta: 'Guardado.', recomendado: 'Listo: la IA revisó tus anuncios.' };
    const vista = async (req, res, extra = {}) => {
      const dias = [7, 30, 90].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30;
      // La lista de cuentas es solo para Kuper: su token puede ver cuentas de otros clientes.
      const [rend, cuentas] = await Promise.all([anuncios.rendimiento(req.client, { dias }), app ? { lista: null, error: '' } : anuncios.cuentas(req.client)]);
      res.status(extra.error ? 400 : 200).send(V.anunciosPage(req.client, { rend, cuentas: cuentas.lista, cuentasError: cuentas.error, aj: anuncios.ajustes(req.client), listo: anuncios.listo(req.client), ia: anuncios.ultimasRecomendaciones(req.client),
        publicos: anuncios.publicos(req.client), SEGMENTOS: anuncios.SEGMENTOS, base: base(req), app, ok: OK[req.query.ok] || (req.query.publico ? `Público listo en Meta: ${String(req.query.publico).slice(0, 120)}` : ''), ...extra }));
    };
    router.get(`${prefix}/anuncios`, (req, res, next) => vista(req, res).catch(next));
    router.post(`${prefix}/anuncios/cuenta`, (req, res) => {
      const c = String(req.body.cuenta || '').trim().replace(/^act_/, '');
      if (c && !/^\d{5,20}$/.test(c)) return vista(req, res, { error: 'El ID de la cuenta publicitaria son solo números (lo ves en el Administrador de anuncios, junto al nombre de la cuenta).' });
      db.updateClient(req.client.id, { config: { ...req.client.config, anuncios: { ...anuncios.ajustes(req.client), cuenta: c ? `act_${c}` : '' } } });
      res.redirect(`${base(req)}/anuncios?ok=cuenta`);
    });
    router.post(`${prefix}/anuncios/recomendar`, async (req, res, next) => {
      try { await anuncios.recomendar(req.client, await anuncios.rendimiento(req.client, { dias: Number(req.body.dias) || 30 })); res.redirect(`${base(req)}/anuncios?ok=recomendado`); }
      catch (e) { vista(req, res, { error: /Todavía no hay/.test(e.message) ? e.message : 'La IA no pudo revisar los anuncios en este momento.' }).catch(next); }
    });
    router.post(`${prefix}/anuncios/publico`, async (req, res, next) => {
      try {
        const r = await anuncios.crearPublico(req.client, { segmento: String(req.body.segmento || ''), similar: req.body.similar === '1' });
        seg.auditar(req, 'publico_meta', `${req.client.nombre}: ${req.body.segmento}`);
        res.redirect(`${base(req)}/anuncios?publico=${encodeURIComponent(`${r.contactos} contactos${r.similar_id ? ' + público similar' : ''}${r.pocos ? ' (Meta lo empieza a usar en anuncios desde unos 100)' : ''}`)}`);
      } catch (e) { vista(req, res, { error: e.message }).catch(next); }
    });
  }

  // Correo como canal: conectar el buzón, aprobar o editar lo que contesta la IA.
  function correoRoutes(router, base, { app = false, prefix = '' } = {}) {
    const autor = (req) => req.sesion?.user?.nombre || 'Kuper';
    const OK = { ajustes: 'Guardado.', probado: 'Conexión correcta: el panel puede leer y enviar correo.', revisado: 'Buzón revisado.', enviado: 'Respuesta enviada.', descartado: 'Descartado.', inicio: 'Listo: desde ahora se contestan los correos nuevos (los anteriores no se tocan).' };
    const vista = (req, res, extra = {}) => {
      const f = ['borrador', 'respondido', 'error'].includes(req.query.f) ? req.query.f : '';
      res.status(extra.error ? 400 : 200).send(V.correoPage(req.client, { aj: correo.ajustes(req.client), cuenta: correo.cuenta(req.client), lista: correo.listar(req.client.id, { estado: f }),
        resumen: correo.resumen(req.client.id), PROVEEDORES: correo.PROVEEDORES, MODOS: correo.MODOS, filtro: f, base: base(req), app, ok: OK[req.query.ok] || '', ...extra }));
    };
    router.get(`${prefix}/correo`, (req, res) => vista(req, res));
    router.post(`${prefix}/correo/ajustes`, (req, res) => {
      const b = req.body || {}, creds = db.clientCredentials(req.client), prev = creds.correo || {};
      const preset = correo.PROVEEDORES[b.proveedor] || null;
      const t = (v, n) => String(v || '').trim().slice(0, n);
      const nueva = { imap_host: t(preset?.imap_host || b.imap_host || prev.imap_host, 120).toLowerCase(), imap_port: Number(preset?.imap_port || b.imap_port || prev.imap_port || 993),
        smtp_host: t(preset?.smtp_host || b.smtp_host || prev.smtp_host, 120).toLowerCase(), smtp_port: Number(preset?.smtp_port || b.smtp_port || prev.smtp_port || 465),
        usuario: t(b.usuario || prev.usuario, 160).toLowerCase(), password: t(b.password, 300) || prev.password || '' };
      if (nueva.usuario && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nueva.usuario)) return vista(req, res, { error: 'Escribe el correo completo de la cuenta (ej. hola@tumarca.com).' });
      db.updateClient(req.client.id, { config: { ...req.client.config, correo: { activo: b.activo === '1', modo: correo.MODOS[b.modo] ? b.modo : 'borrador', nombre: t(b.nombre, 80), firma: String(b.firma || '').replace(/\r\n/g, '\n').slice(0, 600) } },
        credentials: { ...creds, correo: nueva } });
      db.logEvent({ clientId: req.client.id, tipo: 'correo_ajustes', detalle: `${autor(req)}${t(b.password, 1) ? ' · contraseña nueva' : ''}` });
      seg.auditar(req, 'correo_ajustes', req.client.nombre);
      res.redirect(`${base(req)}/correo?ok=ajustes`);
    });
    router.post(`${prefix}/correo/probar`, async (req, res) => {
      try { await correo.probar(req.client); res.redirect(`${base(req)}/correo?ok=probado`); } catch (e) { vista(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/correo/revisar`, async (req, res) => {
      try { const r = await correo.revisar(req.client); res.redirect(`${base(req)}/correo?ok=${r.inicio ? 'inicio' : 'revisado'}`); } catch (e) { vista(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/correo/:id/enviar`, async (req, res) => {
      try { await correo.enviar(req.client, req.params.id, req.body.texto, { autor: autor(req) }); res.redirect(`${base(req)}/correo?ok=enviado`); } catch (e) { vista(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/correo/:id/descartar`, (req, res) => { correo.descartar(req.client.id, req.params.id); res.redirect(`${base(req)}/correo?ok=descartado`); });
  }

  function cobrosRoutes(router, base, { app = false, prefix = '' } = {}) {
    const autor = (req) => req.sesion?.user?.nombre || 'Kuper';
    const vista = (req, res, extra = {}) => {
      const creds = db.clientCredentials(req.client);
      res.status(extra.error ? 400 : 200).send(V.cobrosPage(req.client, { aj: cobros.ajustes(req.client), conv: atribucion.ajustes(req.client), hayToken: Boolean(creds.cobros?.token), hayCapi: Boolean(creds.meta?.capi_token),
        lista: cobros.listar(req.client.id), resumen: cobros.resumen(req.client.id), PROVEEDORES: cobros.PROVEEDORES, base: base(req), app,
        etapas: embudo.embudos(req.client).flatMap((e) => e.etapas.map((x) => ({ id: x.id, nombre: x.nombre }))), ok: { ajustes: 'Guardado.', revisado: 'Revisado con el proveedor.' }[req.query.ok] || '', ...extra }));
    };
    router.get(`${prefix}/cobros`, (req, res) => vista(req, res));
    router.post(`${prefix}/cobros/ajustes`, (req, res) => {
      const b = req.body || {};
      const creds = db.clientCredentials(req.client);
      const nuevoToken = String(b.token || '').trim(), nuevoCapi = String(b.capi_token || '').trim();
      db.updateClient(req.client.id, {
        config: { ...req.client.config, cobros: { activo: b.activo === '1', proveedor: cobros.PROVEEDORES[b.proveedor] ? b.proveedor : 'mercadopago', etapa_pagado: String(b.etapa_pagado || '').slice(0, 60),
          monto_max: Math.min(500000, Math.max(10, Number(b.monto_max) || 20000)) }, conversiones: { activo: b.conv_activo === '1', dataset_id: String(b.dataset_id || '').replace(/\D/g, '').slice(0, 30) } },
        credentials: { ...creds, ...(nuevoToken ? { cobros: { token: nuevoToken.slice(0, 300) } } : {}), ...(nuevoCapi ? { meta: { ...(creds.meta || {}), capi_token: nuevoCapi.slice(0, 600) } } : {}) },
      });
      db.logEvent({ clientId: req.client.id, tipo: 'cobros_ajustes', detalle: `${autor(req)}${nuevoToken ? ' · token nuevo' : ''}${nuevoCapi ? ' · token de conversiones nuevo' : ''}` });
      seg.auditar(req, 'cobros_ajustes', req.client.nombre);
      res.redirect(`${base(req)}/cobros?ok=ajustes`);
    });
    router.post(`${prefix}/cobros/revisar`, async (req, res) => {
      try { await cobros.revisar(req.client); res.redirect(`${base(req)}/cobros?ok=revisado`); } catch (e) { vista(req, res, { error: e.message }); }
    });
  }

  // Cupones: canje en sucursal (cajero) y promociones que puede dar el agente.
  function cuponesRoutes(router, base, { app = false, prefix = '' } = {}) {
    const autor = (req) => req.sesion?.user?.nombre || 'Kuper';
    const vista = (req, res, extra = {}) => {
      const codigo = String(req.query.codigo || extra.codigo || '').slice(0, 30);
      res.status(extra.error ? 400 : 200).send(V.cuponesPage(req.client, { aj: cupones.ajustes(req.client), lista: cupones.listar(req.client.id, { limit: 60 }), resumen: cupones.resumen(req.client.id),
        consulta: codigo ? cupones.consultar(req.client, codigo) : null, codigo, base: base(req), app, sucursal: String(req.query.sucursal || extra.sucursal || '').slice(0, 80),
        ok: { promociones: 'Promociones guardadas. Tu agente ya puede darlas.' }[req.query.ok] || '', ...extra }));
    };
    router.get(`${prefix}/cupones`, (req, res) => vista(req, res));
    router.post(`${prefix}/cupones/canjear`, (req, res) => {
      try {
        const x = cupones.canjear(req.client, req.body.codigo, { autor: autor(req), sucursal: req.body.sucursal });
        seg.auditar(req, 'cupon_canjeado', `${req.client.nombre}: ${x.cupon.codigo}`);
        vista(req, res, { codigo: x.cupon.codigo, sucursal: req.body.sucursal, canjeado: true });
      } catch (e) { vista(req, res, { codigo: req.body.codigo, sucursal: req.body.sucursal, error: e.message }); }
    });
    router.post(`${prefix}/cupones/promociones`, (req, res, next) => upload.any()(req, res, (e) => (e ? vista(req, res, { error: `Imagen: ${e.message}` }) : next())), (req, res) => {
      const b = req.body || {};
      const archivo = (i) => (req.files || []).find((f) => f.fieldname === `imagen_${i}`);
      const filas = Array.from({ length: 20 }, (_, i) => i + 1).filter((i) => b[`beneficio_${i}`] !== undefined).map((i) => ({ id: b[`id_${i}`], nombre: b[`nombre_${i}`], beneficio: b[`beneficio_${i}`], cuando: b[`cuando_${i}`],
        vigencia_horas: b[`vigencia_${i}`], max_dia: b[`max_${i}`], activa: b[`activa_${i}`] === '1', modo: b[`modo_${i}`], imagen: archivo(i)?.filename || b[`imagen_actual_${i}`] }));
      const promociones = cupones.limpiarPromociones(filas);
      db.updateClient(req.client.id, { config: { ...req.client.config, cupones: { activo: b.activo === '1', prefijo: String(b.prefijo || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8), promociones } } });
      db.logEvent({ clientId: req.client.id, tipo: 'cupones_promociones', detalle: `${autor(req)}: ${promociones.length} promociones` });
      seg.auditar(req, 'cupones_promociones', req.client.nombre);
      res.redirect(`${base(req)}/cupones?ok=promociones`);
    });
  }

  // Campañas de WhatsApp con segmentos y aprobación (admin y cliente).
  function difusionRoutes(router, base, { app = false, prefix = '' } = {}) {
    const autor = (req) => req.sesion?.user?.nombre || 'Kuper';
    // El formulario manda variables como var_fuente_1, var_texto_1…
    // Imagen del encabezado (JPG o PNG): se guarda en /media y se manda a WhatsApp con su link público.
    const conImagen = (req, res, next) => upload.single('imagen')(req, res, (e) => {
      if (e) return vista(req, res, { error: `Imagen: ${e.message}`, form: leerForm(req.body || {}) });
      if (req.file && !difusion.TIPOS_IMAGEN.includes(req.file.mimetype)) { fs.rmSync(req.file.path, { force: true }); req.file = null; return vista(req, res, { error: 'La imagen del encabezado debe ser JPG o PNG.', form: leerForm(req.body || {}) }); }
      next();
    });
    const linkMedia = (f) => `${config.publicBaseUrl}/media/${path.basename(f.path)}`;
    const leerForm = (b, file = null) => ({ ...b, imagen: file ? linkMedia(file) : difusion.linkImagen(b.imagen_url), filtros: difusion.limpiarFiltros({ embudo: b.embudo, etapas: [].concat(b.etapas || []), tags: b.tags, origen: b.origen, resultado: b.resultado, sin_actividad: b.sin_actividad, max_dias: b.max_dias }),
      variables: Array.from({ length: 10 }, (_, i) => (b[`var_fuente_${i + 1}`] ? { fuente: b[`var_fuente_${i + 1}`], texto: b[`var_texto_${i + 1}`] } : null)).filter(Boolean) });
    const vista = async (req, res, extra = {}) => {
      let lista = null, errorPlantillas = '';
      let todas = null;
      try { todas = await difusion.todasPlantillas(req.client); lista = todas && todas.filter((t) => t.estado === 'APPROVED'); } catch (e) { errorPlantillas = e.message; }
      const form = extra.form || {};
      const seg = extra.form ? difusion.segmento(req.client, form.filtros) : null;
      if (seg) seg.ejemplos = seg.leads.slice(0, 6).map((l) => ({ nombre: l.nombre || l.telefono, telefono: l.telefono,
        texto: form.cuerpo ? difusion.render(form.cuerpo, difusion.valores(req.client, l, form.variables)) : '' }));
      res.status(extra.error ? 400 : 200).send(V.difusionPage(req.client, { campanas: difusion.listar(req.client.id), plantillas: lista, todas, CATEGORIAS: difusion.CATEGORIAS, errorPlantillas, directo: difusion.directo(req.client),
        recordatorios: recordatorios.ajustes(req.client), recRecientes: recordatorios.recientes(req.client.id),
        agente: agente.agenteConfigurado(req.client), embudos: embudo.embudos(req.client), base: base(req), app, form, seg, ESTADOS: difusion.ESTADOS, FUENTES: difusion.FUENTES,
        FRECUENCIA: difusion.FRECUENCIA_DIAS, ok: { creada: 'Campaña creada. Revísala y apruébala para que empiece a enviarse.', aprobar: 'Aprobada: se empieza a enviar en horario (9 a 20 h).', pausar: 'Campaña en pausa.',
          reanudar: 'Campaña reanudada.', cancelar: 'Campaña cancelada.', reintentar: 'Los que fallaron se vuelven a intentar.', recordatorios: 'Recordatorios guardados.', plantilla_borrada: 'Plantilla borrada de tu cuenta de WhatsApp.', ahora: `Enviada: ${Number(req.query.n) || 0} mensaje(s). Revisa el WhatsApp del contacto.`, plantilla: 'Plantilla enviada a Meta. Normalmente la aprueban en minutos; su estado aparece en "Tus plantillas".' }[req.query.ok] || '', ...extra }));
    };
    router.get(`${prefix}/difusion`, (req, res) => vista(req, res));
    router.post(`${prefix}/difusion/vista`, conImagen, (req, res) => vista(req, res, { form: leerForm(req.body || {}, req.file) }));
    router.post(`${prefix}/difusion/nueva`, conImagen, (req, res) => {
      const form = leerForm(req.body || {}, req.file);
      try { difusion.crear(req.client, form, autor(req)); seg.auditar(req, 'difusion_creada', req.client.nombre); res.redirect(`${base(req)}/difusion?ok=creada`); }
      catch (e) { vista(req, res, { form, error: e.message }); }
    });
    router.post(`${prefix}/difusion/plantilla`, conImagen, async (req, res) => {
      const b = req.body || {};
      try {
        const imagen = req.file ? { ruta: req.file.path, mime: req.file.mimetype, url: linkMedia(req.file) } : null;
        await difusion.crearPlantilla(req.client, { nombre: b.nombre, categoria: b.categoria, idioma: b.idioma, cuerpo: b.cuerpo, pie: b.pie, imagen, ejemplos: Array.from({ length: 10 }, (_, i) => b[`ejemplo_${i + 1}`]) });
        seg.auditar(req, 'plantilla_creada', `${req.client.nombre}: ${b.nombre}`);
        res.redirect(`${base(req)}/difusion?ok=plantilla#plantillas`);
      } catch (e) { vista(req, res, { error: `Plantilla: ${e.message}`, plantillaForm: b }); }
    });
    router.post(`${prefix}/difusion/plantilla/borrar`, async (req, res) => {
      try {
        await difusion.borrarPlantilla(req.client, req.body.nombre);
        seg.auditar(req, 'plantilla_borrada', `${req.client.nombre}: ${req.body.nombre}`);
        res.redirect(`${base(req)}/difusion?ok=plantilla_borrada#plantillas`);
      } catch (e) { vista(req, res, { error: `Plantilla: ${e.message}` }); }
    });
    router.post(`${prefix}/difusion/recordatorios`, (req, res) => {
      const r = recordatorios.limpiar(req.body || {});
      if (r.activo && !/^[a-z0-9_]+$/.test(r.plantilla)) return vista(req, res, { error: 'Para activar los recordatorios pon el nombre de la plantilla aprobada.' });
      db.updateClient(req.client.id, { config: { ...req.client.config, recordatorios: r } });
      db.logEvent({ clientId: req.client.id, tipo: 'recordatorios_ajustes', detalle: `${autor(req)}: ${r.activo ? `activos (${r.horas.join(' y ')} h antes)` : 'apagados'}` });
      seg.auditar(req, 'recordatorios_ajustes', req.client.nombre);
      res.redirect(`${base(req)}/difusion?ok=recordatorios`);
    });
    router.post(`${prefix}/difusion/:difId/enviar-ahora`, async (req, res) => {
      try {
        const r = await difusion.enviarAhora(req.client, req.params.difId, autor(req));
        seg.auditar(req, 'difusion_enviar_ahora', req.client.nombre);
        if (r.errores && !r.enviados) return vista(req, res, { error: `No se pudo enviar: ${r.error}` });
        res.redirect(`${base(req)}/difusion?ok=ahora&n=${r.enviados}`);
      } catch (e) { vista(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/difusion/:difId/:accion`, (req, res) => {
      if (!['aprobar', 'pausar', 'reanudar', 'cancelar', 'reintentar'].includes(req.params.accion)) return res.status(404).send('No encontrado');
      try {
        if (req.params.accion === 'reintentar') difusion.reintentarErrores(req.client, req.params.difId);
        else difusion.cambiarEstado(req.client, req.params.difId, req.params.accion, autor(req));
        seg.auditar(req, `difusion_${req.params.accion}`, req.client.nombre);
        res.redirect(`${base(req)}/difusion?ok=${req.params.accion}`);
      } catch (e) { vista(req, res, { error: e.message }); }
    });
  }

  // Editor de lo que sabe el agente (admin y cliente).
  function conocimientoRoutes(router, base, { app = false, prefix = '' } = {}) {
    const vista = (req, res, extra = {}) => {
      const wa = { listo: waSignup.configurado(), appId: config.whatsappApp.id, configId: config.whatsappApp.configId, graph: config.whatsappApp.graph, estado: waSignup.estado(req.client),
        agente: Boolean(db.clientCredentials(req.client).agente_url) };
      // El botón de Meta abre una ventana de Facebook que tiene que poder hablar con esta página.
      if (wa.listo) {
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        res.setHeader('Content-Security-Policy', String(res.getHeader('Content-Security-Policy') || '')
          .replace("script-src 'self' 'unsafe-inline'", "script-src 'self' 'unsafe-inline' https://connect.facebook.net")
          .replace("connect-src 'self'", "connect-src 'self' https://*.facebook.com https://connect.facebook.net") + "; frame-src https://*.facebook.com");
      }
      const pd = { paises: paises.ajustes(req.client), docs: docs.ajustes(req.client), presentes: paises.presentes(req.client), asesores: embudo.asesores(req.client),
        etapas: embudo.embudos(req.client).flatMap((e) => e.etapas.map((x) => ({ id: x.id, nombre: embudo.embudos(req.client).length > 1 ? `${e.nombre} · ${x.nombre}` : x.nombre }))), saEmail: agenda.serviceAccount()?.client_email || '' };
      res.status(extra.error ? 400 : 200).send(V.conocimientoPage(req.client, conoc.actual(req.client.id), conoc.versiones(req.client.id), { base: base(req), app, wa, pd, ...extra }));
    };
    // "Conectar WhatsApp": la ventana de Meta regresa el código y el número elegido.
    // Diagnóstico del botón "Conectar WhatsApp": cada paso de la ventana de Meta queda en el registro (sin códigos ni tokens).
    router.post(`${prefix}/agente/whatsapp/diag`, express.json({ limit: '4kb' }), (req, res) => {
      const b = req.body || {};
      const limpio = Object.fromEntries(Object.entries(b).filter(([k]) => /^[a-z_]{1,20}$/.test(k)).map(([k, v]) => [k, typeof v === 'boolean' || typeof v === 'number' ? v : String(v ?? '').slice(0, 120)]));
      console.log(`[whatsapp signup] ${req.client.nombre}: ${JSON.stringify(limpio)}`);
      res.json({ ok: true });
    });
    // Conectar WhatsApp abriendo directo la ventana de Meta (sin el SDK del navegador): Meta regresa a /agente/whatsapp/regreso
    // con la autorización y se canjea con esa misma dirección. Un "state" de un solo uso amarra el regreso a esta marca.
    const regresoUrl = (req) => `${config.publicBaseUrl}${base(req)}/agente/whatsapp/regreso`;
    // Solo administradores de Kuper: conectar el panel con un token de usuario del sistema (el negocio dueño de la app).
    router.post(`${prefix}/agente/whatsapp/token`, async (req, res) => {
      if (!req.sesion?.admin) return res.status(403).send('Solo administradores');
      try {
        const r = await waSignup.conectarConToken(req.client, { token: req.body.token, waba_id: req.body.waba_id, phone_number_id: req.body.phone_number_id });
        seg.auditar(req, 'whatsapp_conectado_token', `${req.client.nombre}: ${r.numero}`);
        res.redirect(`${base(req)}/agente?aviso=${encodeURIComponent(`WhatsApp conectado al panel con token del sistema: ${r.numero}. No se cambió nada en el agente.`)}`);
      } catch (e) { console.error('[whatsapp conectar]', e.message); vista(req, res, { error: `WhatsApp: ${e.message}` }); }
    });
    router.get(`${prefix}/agente/whatsapp/abrir`, (req, res) => {
      if (!waSignup.configurado()) return vista(req, res, { error: 'WhatsApp: falta configurar la app de Meta de Kuper en el panel.' });
      const state = nodeCrypto.randomBytes(18).toString('hex');
      db.kvSet(`wa_state:${state}`, JSON.stringify({ c: req.client.id, coex: req.query.coex === '1', n: String(req.query.numero || '').slice(0, 20),
        w: String(req.query.waba || '').replace(/\D/g, '').slice(0, 25), p: String(req.query.phone || '').replace(/\D/g, '').slice(0, 25), t: Date.now() }));
      console.log(`[whatsapp signup] ${req.client.nombre}: {"paso":"abrir_directo","coexistencia":${req.query.coex === '1'}}`);
      res.redirect(waSignup.urlAutorizacion({ redirect: regresoUrl(req), state, coexistencia: req.query.coex === '1' }));
    });
    router.get(`${prefix}/agente/whatsapp/regreso`, async (req, res) => {
      const state = String(req.query.state || '').replace(/[^a-f0-9]/g, '');
      let st = null; try { st = JSON.parse(db.kvGet(`wa_state:${state}`) || 'null'); } catch { /* sin state */ }
      if (state) db.kvSet(`wa_state:${state}`, 'null'); // un solo uso
      if (!st || st.c !== req.client.id || Date.now() - st.t > 30 * 60000) return vista(req, res, { error: 'WhatsApp: la conexión caducó o no corresponde a esta marca. Vuelve a tocar "Conectar".' });
      if (req.query.error) return vista(req, res, { error: `WhatsApp: ${String(req.query.error_description || req.query.error_reason || 'se canceló la ventana de Meta').replace(/\+/g, ' ').slice(0, 200)}` });
      try {
        const r = await waSignup.conectar(req.client, { code: String(req.query.code || ''), evento: st.coex ? 'coexistencia' : '', numero: st.n, waba_id: st.w, phone_number_id: st.p, redirect: regresoUrl(req) });
        seg.auditar(req, 'whatsapp_conectado', `${req.client.nombre}: ${r.numero}`);
        res.redirect(`${base(req)}/agente?aviso=${encodeURIComponent(`WhatsApp conectado: ${r.numero}${r.nombre ? ` (${r.nombre})` : ''}. Tu agente ya contesta en ese número.${r.avisos?.length ? ` ${r.avisos.join(' ')}` : ''}`)}`);
      } catch (e) { console.error('[whatsapp conectar]', e.message); vista(req, res, { error: `WhatsApp: ${e.message}` }); }
    });
    router.post(`${prefix}/agente/whatsapp`, async (req, res) => {
      try {
        const r = await waSignup.conectar(req.client, { code: String(req.body.code || ''), waba_id: req.body.waba_id, phone_number_id: req.body.phone_number_id, evento: String(req.body.evento || ''), numero: String(req.body.numero || '').slice(0, 20), pagina: String(req.body.pagina || '').slice(0, 300) });
        seg.auditar(req, 'whatsapp_conectado', `${req.client.nombre}: ${r.numero}`);
        res.redirect(`${base(req)}/agente?aviso=${encodeURIComponent(`WhatsApp conectado: ${r.numero}${r.nombre ? ` (${r.nombre})` : ''}. Tu agente ya contesta en ese número.${r.coexistencia ? ' Sigues pudiendo usar tu app de WhatsApp Business.' : ''}${r.avisos.length ? ` Ojo: ${r.avisos.join(' ')}` : ''}`)}`);
      } catch (e) { console.error('[whatsapp conectar]', e.message); vista(req, res, { error: `WhatsApp: ${e.message}` }); }
    });
    router.get(`${prefix}/agente`, (req, res) => vista(req, res, { ok: req.query.aviso ? String(req.query.aviso).slice(0, 300) : req.query.ok ? 'Guardado. Tu agente lo usa desde su siguiente respuesta.' : '' }));
    router.post(`${prefix}/agente`, (req, res) => {
      const datos = Object.fromEntries(Object.keys(conoc.CAMPOS).map((k) => [k, req.body[`dato_${k}`]]));
      try { conoc.guardar(req.client.id, { texto: req.body.texto, datos }, req.sesion?.user?.nombre || 'Kuper'); pruebasAgente.programar(req.client); res.redirect(`${base(req)}/agente?ok=1`); }
      catch (e) { vista(req, res, { error: e.message, borrador: { texto: req.body.texto, datos } }); }
    });
    // Probar agente: chat de prueba con el agente real (sin efectos) y preguntas de control.
    const verProbar = (req, res, extra = {}) => res.status(extra.error ? 400 : 200).send(V.probarAgentePage(req.client, { preguntas: pruebasAgente.lista(req.client), ultimo: pruebasAgente.resultado(req.client),
      conectado: agente.agenteConfigurado(req.client), base: base(req), app, ok: { agregada: 'Pregunta agregada.', quitada: 'Pregunta quitada.', corriendo: 'Corriendo las pruebas: tarda unos segundos por pregunta. Recarga en un momento.' }[req.query.ok] || '', ...extra }));
    router.get(`${prefix}/agente/probar`, (req, res) => verProbar(req, res));
    router.post(`${prefix}/agente/probar/chat`, express.json({ limit: '60kb' }), async (req, res) => {
      try { const r = await pruebasAgente.probar(req.client, req.body?.mensajes); res.json({ respuesta: r.respuesta, acciones: r.acciones || [] }); }
      catch (e) { res.status(502).json({ error: /no tiene su agente/.test(e.message) ? e.message : 'El agente no respondió. Intenta de nuevo.' }); }
    });
    router.post(`${prefix}/agente/pruebas`, (req, res) => {
      try { pruebasAgente.agregar(req.client, req.body || {}); res.redirect(`${base(req)}/agente/probar?ok=agregada`); } catch (e) { verProbar(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/agente/pruebas/:id/quitar`, (req, res) => { pruebasAgente.quitar(req.client, String(req.params.id)); res.redirect(`${base(req)}/agente/probar?ok=quitada`); });
    router.post(`${prefix}/agente/pruebas/correr`, (req, res) => {
      pruebasAgente.correr(req.client, { motivo: 'manual' }).catch(() => {});
      res.redirect(`${base(req)}/agente/probar?ok=corriendo`);
    });
    // Llenar "Lo que sabe tu agente" desde su página web: la IA arma un borrador; no se guarda hasta que lo revisan.
    router.post(`${prefix}/agente/desde-web`, async (req, res) => {
      const k = conoc.actual(req.client.id);
      try {
        const r = await sitioweb.borradorDesdeWeb(req.client, req.body.url);
        db.logEvent({ clientId: req.client.id, tipo: 'conocimiento_desde_web', detalle: r.url });
        vista(req, res, { ok: `Listo: armé la información con ${r.url}. Revísala, completa lo que diga [completar] y toca Guardar (todavía no se ha guardado).`, borrador: { texto: r.texto, datos: k?.datos || {} } });
      } catch (e) { vista(req, res, { error: e.message }); }
    });
    // Pausar o reanudar el agente: se guarda aquí (el agente lo lee cada 5 min) y se le avisa al momento.
    // Países por lada (etiqueta y asesor por país) y documentos por WhatsApp (expediente y Google Drive).
    router.post(`${prefix}/agente/paises-documentos`, (req, res) => {
      const b = req.body || {};
      const asesores = {};
      for (const [k, v] of Object.entries(b)) if (k.startsWith('asesor_') && Number(v)) asesores[decodeURIComponent(k.slice(7))] = Number(v);
      const carpeta = String(b.drive_carpeta || '').trim().match(/folders\/([\w-]+)/)?.[1] || String(b.drive_carpeta || '').trim().replace(/[^\w-]/g, '').slice(0, 80);
      const requeridos = String(b.requeridos || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 15).map((x) => x.slice(0, 60));
      if (paises.ajustes(req.client).activo && b.paises_activo !== '1') paises.quitarEtiquetas(req.client); // al apagarlo se quitan las etiquetas de país
      db.updateClient(req.client.id, { config: { ...req.client.config, paises: { activo: b.paises_activo === '1', asesores },
        cierre_pregunta: { activo: b.cierre_activo === '1', texto: String(b.cierre_texto || '').replace(/\s+/g, ' ').trim().slice(0, 200) },
        etiquetas: [...new Set(String(b.etiquetas || '').split('\n').map((x) => x.trim().slice(0, 30)).filter(Boolean))].slice(0, 60),
        documentos: { activo: b.docs_activo === '1', requeridos, drive_carpeta: carpeta, etapa_completos: String(b.etapa_completos || '').slice(0, 60) } } });
      db.logEvent({ clientId: req.client.id, tipo: 'paises_documentos', detalle: `${req.sesion?.user?.nombre || 'Kuper'}: países ${b.paises_activo === '1' ? 'sí' : 'no'}, documentos ${b.docs_activo === '1' ? 'sí' : 'no'}` });
      res.redirect(`${base(req)}/agente?ok=1`);
    });
    // Avisos temporales (promos, cierres, agotados) con fecha de vencimiento.
    router.post(`${prefix}/agente/avisos`, (req, res) => {
      try {
        const lista = conoc.nuevoAviso(req.client, req.body || {}, req.sesion?.user?.nombre || 'Kuper');
        db.updateClient(req.client.id, { config: { ...req.client.config, avisos_temporales: lista } });
        db.logEvent({ clientId: req.client.id, tipo: 'aviso_temporal', detalle: `${String(req.body.texto).slice(0, 80)} (hasta ${req.body.hasta})` });
        res.redirect(`${base(req)}/agente?ok=aviso`);
      } catch (e) { vista(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/agente/avisos/:avId/quitar`, (req, res) => {
      db.updateClient(req.client.id, { config: { ...req.client.config, avisos_temporales: conoc.avisos(req.client).filter((a) => a.id !== req.params.avId) } });
      res.redirect(`${base(req)}/agente?ok=aviso_quitado`);
    });
    router.post(`${prefix}/agente/pausa`, async (req, res) => {
      const pausado = req.body.pausado === '1';
      const autor = req.sesion?.user?.nombre || 'Kuper';
      db.updateClient(req.client.id, { config: { ...req.client.config, agente_pausado: pausado } });
      db.logEvent({ clientId: req.client.id, tipo: pausado ? 'agente_pausado' : 'agente_reanudado', detalle: autor });
      seg.auditar(req, pausado ? 'agente_pausado' : 'agente_reanudado', req.client.nombre);
      let aviso = pausado ? 'Agente en pausa: ya no contesta ni manda seguimientos. Los mensajes siguen llegando aquí.' : 'Agente activo otra vez.';
      if (agente.agenteConfigurado(req.client)) {
        try {
          const r = await agente.llamarAgente(req.client, 'POST', '/pausa', { pausado, autor }, { timeout: 6000 });
          if (!pausado && r?.por_env) aviso = 'Lo reanudé aquí, pero el agente sigue en pausa desde el servidor (AGENTE_PAUSADO=1 en su .env). Kuper tiene que quitarlo.';
        } catch { aviso += ' (El agente lo toma en los próximos 5 minutos.)'; }
      } else aviso += ' (El agente lo toma en los próximos 5 minutos.)';
      res.redirect(`${base(req)}/agente?aviso=${encodeURIComponent(aviso)}`);
    });
    // Pausar o reanudar las llamadas: en pausa, la asistente pasa todas las llamadas al equipo (lo lee en cada llamada).
    router.post(`${prefix}/agente/pausa-llamadas`, (req, res) => {
      const pausado = req.body.pausado === '1';
      const autor = req.sesion?.user?.nombre || 'Kuper';
      db.updateClient(req.client.id, { config: { ...req.client.config, llamadas_pausado: pausado } });
      db.logEvent({ clientId: req.client.id, tipo: pausado ? 'llamadas_pausadas' : 'llamadas_reanudadas', detalle: autor });
      seg.auditar(req, pausado ? 'llamadas_pausadas' : 'llamadas_reanudadas', req.client.nombre);
      res.redirect(`${base(req)}/agente?aviso=${encodeURIComponent(pausado ? 'Llamadas en pausa: desde la siguiente llamada, todas pasan a tu equipo.' : 'Llamadas activas: la asistente vuelve a contestar.')}`);
    });
    // Airtable del cliente (solo lectura) para la disponibilidad de oficinas.
    router.post(`${prefix}/agente/airtable`, async (req, res) => {
      try {
        const creds = db.clientCredentials(req.client);
        const prev = creds.airtable || {};
        const link = airtable.leerLink(req.body.link);
        const token = String(req.body.token || '').trim() || prev.token;
        if (!token) throw new Error('Pega el token de Airtable.');
        await airtable.leerRegistros({ token, ...link }); // prueba antes de guardar
        db.updateClient(req.client.id, { credentials: { ...creds, airtable: { ...prev, token, ...link } } }); // conserva las tablas de sedes y reservas
        const st = await airtable.sincronizar(db.getClient(req.client.id));
        seg.auditar(req, 'airtable_conectado', req.client.nombre);
        res.redirect(`${base(req)}/agente?aviso=${encodeURIComponent(`Airtable conectado: ${st?.n ?? 0} oficinas o puestos disponibles. Se actualiza cada 15 minutos.`)}`);
      } catch (e) { vista(req, res, { error: `Airtable: ${e.message}` }); }
    });
    router.post(`${prefix}/agente/airtable/quitar`, (req, res) => {
      const { airtable: _a, ...rest } = db.clientCredentials(req.client);
      db.updateClient(req.client.id, { credentials: rest });
      db.kvSet(`airtable:${req.client.id}`, 'null');
      res.redirect(`${base(req)}/agente?aviso=${encodeURIComponent('Airtable desconectado.')}`);
    });
    router.post(`${prefix}/agente/horario-llamadas`, (req, res) => {
      try {
        const c = embudo.guardarHorarioLlamadas(req.client, req.body || {}), h = embudo.horarioLlamadas(c);
        db.logEvent({ clientId: c.id, tipo: 'horario_llamadas', detalle: `${embudo.MODOS_LLAMADAS[h.modo]}${h.modo === 'fuera_de_horario' ? ` · equipo ${h.de}-${h.a}` : ''}` });
        res.redirect(`${base(req)}/agente?aviso=${encodeURIComponent('Horario de llamadas guardado.')}`);
      } catch (e) { vista(req, res, { error: e.message }); }
    });
    router.post(`${prefix}/agente/horario`, (req, res) => {
      try {
        const c = embudo.guardarHorario(req.client, req.body || {});
        db.logEvent({ clientId: c.id, tipo: 'horario_ia', detalle: `${embudo.MODOS_IA[c.config.ia_modo]} · equipo ${c.config.horario_equipo.de}-${c.config.horario_equipo.a}` });
        res.redirect(`${base(req)}/agente?ok=1`);
      } catch (e) { vista(req, res, { error: e.message }); }
    });
    // Archivos que el agente puede mandar por WhatsApp (brochure, catálogo, menú…).
    router.post(`${prefix}/agente/archivos`, (req, res, next) => uploadDoc.single('archivo')(req, res, (e) => (e ? vista(req, res, { error: e.message }) : next())), (req, res) => {
      if (!req.file) return vista(req, res, { error: 'Sube un PDF, una imagen (JPG/PNG) o un video MP4.' });
      if (req.file.mimetype === 'application/pdf' && req.file.size > 16 * 1024 * 1024) { fs.rmSync(req.file.path, { force: true }); return vista(req, res, { error: 'El PDF pesa más de 16 MB, el máximo de WhatsApp. Compártelo más ligero.' }); }
      const lista = Array.isArray(req.client.config.archivos_agente) ? req.client.config.archivos_agente : [];
      if (lista.length >= 15) { fs.rmSync(req.file.path, { force: true }); return vista(req, res, { error: 'Máximo 15 archivos. Quita alguno antes.' }); }
      const nombre = String(req.body.nombre || '').trim().slice(0, 60) || 'Archivo';
      const tipo = req.file.mimetype === 'application/pdf' ? 'document' : req.file.mimetype.startsWith('video/') ? 'video' : 'image';
      const nuevo = { id: randomToken(6), nombre, cuando: String(req.body.cuando || '').trim().slice(0, 160), archivo: req.file.path, tipo, original: String(req.file.originalname || '').slice(0, 120), subido: new Date().toISOString() };
      db.updateClient(req.client.id, { config: { ...req.client.config, archivos_agente: [...lista, nuevo] } });
      db.logEvent({ clientId: req.client.id, tipo: 'archivo_agente', detalle: nombre });
      res.redirect(`${base(req)}/agente?ok=1`);
    });
    router.post(`${prefix}/agente/archivos/:fid/borrar`, (req, res) => {
      const lista = Array.isArray(req.client.config.archivos_agente) ? req.client.config.archivos_agente : [];
      const quitado = lista.find((a) => a.id === req.params.fid);
      if (quitado) fs.rmSync(quitado.archivo, { force: true });
      db.updateClient(req.client.id, { config: { ...req.client.config, archivos_agente: lista.filter((a) => a.id !== req.params.fid) } });
      res.redirect(`${base(req)}/agente?ok=1`);
    });
    router.post(`${prefix}/agente/restaurar/:vid`, (req, res) => {
      try { conoc.restaurar(req.client.id, Number(req.params.vid), req.sesion?.user?.nombre || 'Kuper'); res.redirect(`${base(req)}/agente?ok=1`); }
      catch (e) { vista(req, res, { error: e.message }); }
    });
  }

  function postActions(router, back) {
    router.post('/posts/:pid/aprobar', (req, res) => {
      pipe.approvePost(req.post.id, {
        variante: req.body.variante !== undefined ? Number(req.body.variante) : undefined,
        copy: req.body.copy,
        hashtags: req.body.hashtags !== undefined ? req.body.hashtags.split(/\s+/).filter(Boolean).map((h) => (h.startsWith('#') ? h : `#${h}`)) : undefined,
        fecha: req.body.fecha || undefined,
        hora: req.body.hora || undefined,
        tiktok: req.post.plataforma === 'tiktok' ? {
          privacy: req.body.tt_privacy || '',
          allow_comment: req.body.tt_comment === '1', allow_duet: req.body.tt_duet === '1', allow_stitch: req.body.tt_stitch === '1',
          disclose: req.body.tt_disclose === '1', brand_organic: req.body.tt_brand_organic === '1', brand_content: req.body.tt_brand_content === '1',
        } : undefined,
      });
      res.redirect(back(req));
    });
    router.post('/posts/:pid/cambios', (req, res) => { pipe.requestChanges(req.post.id, req.body.comentarios); res.redirect(back(req)); });
    router.post('/posts/:pid/revisar', (req, res) => { pipe.backToReview(req.post.id); res.redirect(back(req)); });
    router.post('/posts/:pid/rechazar', (req, res) => { pipe.rejectPost(req.post.id, req.body.motivo || ''); res.redirect(back(req)); });
    router.post('/posts/:pid/asset', upload.single('archivo'), (req, res) => {
      if (!req.file) throw new Error('Sube una imagen JPG/PNG o un video MP4');
      pipe.attachAsset(req.post.id, req.file.path, req.file.mimetype);
      res.redirect(back(req));
    });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!config.secretKey) { console.error('Falta SECRET_KEY en el .env'); process.exit(1); }
  fs.mkdirSync(mediaDir(), { recursive: true });
  const app = createApp();
  db.recoverInterrupted();
  // HOST=127.0.0.1 en el servidor: solo nginx/Caddy llega al agente; desde fuera, únicamente por https.
  app.listen(config.port, process.env.HOST || '0.0.0.0', () => {
    console.log(`Agente social en ${config.publicBaseUrl} (puerto ${config.port})${config.dryRun ? ' — DRY_RUN activo' : ''}${config.mockLlm ? ' — MOCK_LLM activo' : ''}`);
    if (config.schedulerEnabled) pipe.startScheduler();
    limpieza.iniciar(); // borra lo pesado que ya no se usa (ver src/limpieza.js)
    airtable.iniciar(); // disponibilidad de oficinas desde el Airtable de cada cliente
  });
}
