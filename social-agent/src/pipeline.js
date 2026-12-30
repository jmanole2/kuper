// Orquestación del agente: generar → medios → aprobación → publicar.
import path from 'node:path';
import fs from 'node:fs';
import { config, mediaDir } from './config.js';
import { cleanOutput } from './textcheck.js';
import * as db from './db.js';
import { generatePost, revisarTema, analyzeCompetitors } from './llm/claude.js';
import { validatePost, needsApproval, PLATFORM_RULES } from './rules.js';
import { nextSlot, zonedToUtc, daysUntil, localDate, localTime } from './schedule.js';
import { createVisual } from './animator/index.js';
import { generateImage, imageModelConfigured, ensureJpeg } from './media/image.js';
import { publishPost, publishStory } from './publishers/index.js';
import { fetchCompetitors } from './competitors/instagram.js';
import { tickBlog } from './blog.js';
import { randomToken } from './crypto.js';
import { processKeywordComments } from './engage/keyword.js';
import * as comentarios from './engage/comentarios.js';
import * as difusion from './difusion.js';
import * as recordatorios from './recordatorios.js';
import * as cobros from './pagos-clientes.js';
import * as correo from './correo.js';
import * as carritos from './carritos.js';
import * as pedidos from './pedidos.js';
import * as equipo from './equipo.js';
import * as traspasos from './traspasos.js';
import * as resumenDiario from './resumen-diario.js';
import * as avisosReserva from './avisos-reserva.js';
import * as acuses from './acuses.js';
import { tiene } from './plan.js';
import { recolectarSiToca, enviarReporteSiToca } from './metricas.js';
import { reporteCorreo } from './web/reporte.js';
import { sendMail } from './notify.js';
import { notifyClient } from './notify.js';
import { adaptCaption } from './llm/adapt.js';
import { elegirLinea } from './animator/lineas.js';
import { calcular, propios } from './horarios.js';
import { elegirReceta, erroresReceta, elegirDireccion, resumenGuion, DIRECCIONES, erroresVetados, elegirVisual, accionDe, esSaludo, perfilPara, erroresTema, FUERA_DE_TEMA } from './rotacion.js';

// Cola de trabajos en serie: las generaciones abren Chromium y llaman a APIs, mejor de una en una.
let chain = Promise.resolve();
const running = new Set();
export function enqueue(key, fn) {
  if (running.has(key)) return false;
  running.add(key);
  chain = chain.then(fn).catch((e) => console.error(`[cola] ${key}:`, e)).finally(() => running.delete(key));
  return true;
}
export const idle = () => chain;

const platformCfg = (client, plataforma) => client.config[plataforma] || {};
const modoDe = (client, plataforma) => platformCfg(client, plataforma).modo_publicacion || 'aprobacion';
const horaDe = (client, plataforma) => platformCfg(client, plataforma).hora || '10:00';
/** Redes que no generan su propio contenido: publican el mismo video/carrusel de Instagram con el texto adaptado. */
export const reusesInstagram = (client, plataforma) =>
  plataforma !== 'instagram' && !!platformCfg(client, plataforma).activo && (plataforma === 'tiktok' || !!platformCfg(client, plataforma).reusar_instagram);

export function slotFor(client, plataforma, now = new Date()) {
  return nextSlot({
    lastIso: db.lastDateFor(client.id, plataforma),
    frecuencia: platformCfg(client, plataforma).frecuencia || 'semanal',
    hora: horaDe(client, plataforma),
    tz: config.timezone,
    now,
    minDays: needsApproval(modoDe(client, plataforma)) ? 1 : 0,
  });
}

// Pilares activos ordenados del menos al más usado en lo reciente (para que no hable siempre de lo mismo).
function menosUsados(client, historial) {
  const activos = (client.perfil?.pilares_de_contenido || []).filter((p) => p.activo !== false).map((p) => p.nombre);
  const usos = new Map(activos.map((n) => [n, 0]));
  for (const h of historial) if (usos.has(h.pilar)) usos.set(h.pilar, usos.get(h.pilar) + 1);
  return [...usos.entries()].sort((a, b) => a[1] - b[1]).slice(0, 5).map(([n]) => n);
}

function buildInput(client, plataforma, { feedback, postId, tema, previa, formato, fecha } = {}) {
  const slot = fecha ? { ...slotFor(client, plataforma), fecha } : slotFor(client, plataforma);
  const historial = db.recentHistory(client.id, { excludeId: postId }).map((h) => {
    let salida = null; try { salida = JSON.parse(h.salida_json || 'null'); } catch {}
    return { plataforma: h.plataforma, pilar: h.pilar, tipo_post: h.tipo_post, estructura: h.estructura, formato: h.formato, tema: h.tema, fecha: h.fecha?.slice(0, 10), accion: accionDe(salida), ...resumenGuion(salida) };
  });
  // Al aplicar cambios del cliente no se impone receta: se respeta lo que pidió.
  const receta = feedback ? null : elegirReceta({ perfil: client.perfil, plataforma, historial, formatosPermitidos: platformCfg(client, plataforma).formatos, tema, formato });
  // Los textos de prueba (MOCK_LLM) son fijos: no pueden esquivar temas agotados.
  if (receta && config.mockLlm) { delete receta.evitar; delete receta.recientes; delete receta.sin_estrella; delete receta.accion; delete receta.especial; }
  const report = db.latestCompetitorReport(client.id);
  // Al pedir cambios se conserva la acción y el tema con que nació el post.
  // Lo que pide la persona al corregir manda: ahí la acción queda libre, salvo que pida un saludo.
  const pideSaludo = !receta && esSaludo(feedback.comentarios_del_cliente) && !/\b(quita|sin|borra)\b/i.test(feedback.comentarios_del_cliente);
  const accion = receta ? receta.accion : config.mockLlm ? undefined : pideSaludo ? 'ninguna' : 'libre';
  const especial = receta ? !!receta.especial : !config.mockLlm && (pideSaludo || !!previa?.especial);
  return {
    plataforma,
    accion, especial,
    perfil: perfilPara(client.perfil, { accion: receta || pideSaludo ? accion : previa?.accion, especial }),
    config: client.config,
    historial: { ultimas_publicaciones: historial, fecha_calculada: slot.fecha, sin_publicaciones_previas: slot.sinHistorial, pilares_menos_usados: menosUsados(client, historial) },
    competencia: report ? { ...report.data, fecha_analisis: report.created_at } : null,
    fechaCalculada: slot.fecha,
    scheduledAt: slot.scheduledAt,
    feedback,
    receta,
    ...(tema ? { solicitud: tema } : {}),
  };
}

// Nombre con parte aleatoria: los medios se sirven públicos antes de aprobarse.
const fileBase = (client, post) => path.join(mediaDir(), `${client.slug}-${post.plataforma}-${post.id}-${randomToken(8)}`);

const KIND = { video_animado: 'video', carrusel: 'carrusel', imagen_estatica: 'imagen' };

export function brandOf(client, paleta = null) {
  const p = client.perfil;
  const estilo = typeof p.estilo_visual === 'string' ? p.estilo_visual : p.estilo_visual ? JSON.stringify(p.estilo_visual) : '';
  return {
    name: p.cliente || client.nombre,
    colors: paleta?.colores?.length ? paleta.colores : p.colores_marca || [],
    // La paleta puede fijar fondo, color principal y acento (p. ej. una pieza de fondo claro).
    ...(paleta?.fondo ? { bg: paleta.fondo } : {}), ...(paleta?.primario ? { primary: paleta.primario } : {}), ...(paleta?.acento ? { accent: paleta.acento } : {}),
    fontHead: p.tipografia?.titulos || 'DM Sans',
    fontBody: p.tipografia?.texto || p.tipografia?.titulos || 'DM Sans',
    style: estilo,
    logoPath: client.logo_path && fs.existsSync(client.logo_path) ? client.logo_path : null,
  };
}

/** Lo que el animador recibe como K.content. */
export function visualContent(out) {
  return {
    tipo: KIND[out.formato_contenido], tema: out.tema, pilar: out.pilar_de_contenido, cta: out.cta,
    titular: out.headline_corto, apoyo: out.subheadline,
    ...(out.animacion ? { escenas: out.animacion.escenas, cierre: out.animacion.cierre } : {}),
    ...(out.slides ? { slides: out.slides } : {}),
  };
}

async function produceMedia(client, post, out, { feedback } = {}) {
  const none = { image_path: null, video_path: null, images: [], visual: null };
  if (out.requiere_asset_real || out.formato_contenido === 'solo_texto') return none;
  const base = fileBase(client, post);

  // Imagen con modelo de IA, solo si la marca lo activó y el redactor escribió el prompt.
  if (out.formato_contenido === 'imagen_estatica' && out.prompt_imagen && client.perfil.imagenes_ia && imageModelConfigured()) {
    try {
      const f = ensureJpeg(await generateImage({ prompt: out.prompt_imagen, formato: out.formato_imagen, outFileBase: base }));
      return { ...none, image_path: f, images: [f], visual: { tipo: 'imagen_ia' } };
    } catch (e) {
      db.logEvent({ postId: post.id, clientId: client.id, tipo: 'imagen_fallo', detalle: `${e.message}. Se diseña con el animador.` });
    }
  }

  const kind = KIND[out.formato_contenido];
  const anteriores = db.recentVisuals(client.id, { excludeId: post.id });
  // Con cambios del cliente se conserva la dirección que ya tenía la pieza.
  const direccion = feedback ? DIRECCIONES.find((d) => d.id === post.salida?.visual?.direccion) : elegirDireccion(anteriores, Math.random, { especial: !!out.especial });
  // Paleta y mascota de esta pieza (rotan para que el feed no sea de un solo color); con cambios, las mismas.
  const mascotaPath = client.config?.mascota_path && fs.existsSync(client.config.mascota_path) ? client.config.mascota_path : null;
  const prev = post.salida?.visual || {};
  const vis = feedback
    ? { paleta: (client.perfil.paletas || []).find((p) => p.nombre === prev.paleta) || null, mascota: !!prev.mascota && !!mascotaPath }
    : elegirVisual({ perfil: client.perfil, anteriores, hayMascota: !!mascotaPath });
  // Línea gráfica elegida por la marca (Configuración → Línea gráfica); sin ninguna, la IA inventa cada diseño.
  const linea = elegirLinea(client.perfil, anteriores, feedback ? { actual: prev.linea, comentario: feedback } : {});
  if (linea) {
    vis.mascota = false;
    if (feedback && /\bcolor/i.test(feedback)) vis.paleta = elegirVisual({ perfil: client.perfil, anteriores: [{ paleta: prev.paleta }] }).paleta;
  }
  const brand = brandOf(client, vis.paleta);
  if (vis.mascota) brand.markPath = mascotaPath;
  const r = await createVisual({
    kind,
    formato: out.formato_imagen,
    duration: out.animacion?.duracion_seg ?? 10,
    slides: out.slides?.length || 1,
    content: visualContent(out),
    brand,
    paleta: vis.paleta?.nombre || null,
    mascota: vis.mascota,
    linea,
    plataforma: post.plataforma,
    ideaVisual: out.idea_visual,
    anteriores: feedback ? [] : anteriores,
    direccion: direccion?.txt,
    feedback,
  }, base, { log: (m) => db.logEvent({ postId: post.id, clientId: client.id, tipo: 'animador', detalle: m }) });
  return {
    video_path: r.video,
    image_path: r.cover,
    images: kind === 'carrusel' ? r.images : [],
    visual: { concepto: r.concepto, codigo: r.codigo, rondas: r.rondas, respaldo: !!r.respaldo, direccion: linea ? null : direccion?.id || null, linea, paleta: vis.paleta?.nombre || null, mascota: vis.mascota },
  };
}

/** Escribe los textos y los valida. Con tema pedido, no devuelve un post que trate de otra cosa. */
async function escribir(client, plataforma, input, { modo, feedback, aviso = () => {} }) {
  let sinRevisar = false;
  const validate = async (out) => {
    // Limpia huellas tipográficas (rayas, comillas curvas, invisibles) y luego valida.
    const errs = [...validatePost(cleanOutput(out), {
      perfil: client.perfil, plataforma, modo, historial: input.historial.ultimas_publicaciones,
      fechaCalculada: input.fechaCalculada, formatosPermitidos: platformCfg(client, plataforma).formatos,
      accion: input.accion, especial: input.especial, pedido: input.solicitud,
    }), ...erroresReceta(out, input.receta), ...erroresVetados(out, client.perfil)];
    if (out.error || !input.solicitud || feedback || config.mockLlm) return errs;
    // ¿Trata de lo pedido? Lo lee otra vez la IA; si no se puede, se comparan las palabras.
    const r = await revisarTema(out, input.solicitud);
    sinRevisar = !r;
    return [...(r ? (r.ok ? [] : erroresTema(out, input.solicitud, r.motivo || 'habla de otra cosa')) : erroresTema(out, input.solicitud)), ...errs];
  };
  const fuera = (errs) => errs.some((e) => e.startsWith(FUERA_DE_TEMA));
  let { out, errors } = await generatePost(input, validate);
  if (!out.error && fuera(errors) && !sinRevisar) {
    // Empieza de cero sin ver los posts anteriores, que lo jalan a lo de siempre.
    aviso('La IA no siguió el tema; se intenta de nuevo desde cero');
    ({ out, errors } = await generatePost({ ...input, competencia: null, historial: { fecha_calculada: input.fechaCalculada, ultimas_publicaciones: [] } }, validate));
    if (!out.error && fuera(errors) && !sinRevisar) throw new Error(`La IA no logró hacer el post sobre "${input.solicitud}". No se guardó para no darte uno de otro tema: intenta de nuevo o escribe el tema con más detalle.`);
  }
  return { out, errors };
}

/** Solo los textos, sin guardar ni animar nada (scripts/probar-tema.js). */
export async function probarTexto(clientId, plataforma, tema = '') {
  const client = db.getClient(clientId), input = buildInput(client, plataforma, { tema });
  return { ...(await escribir(client, plataforma, input, { modo: modoDe(client, plataforma) })), accion: input.accion, especial: input.especial };
}

/** Genera (o regenera con feedback) el contenido de un post existente. */
async function fillPost(postId, { feedback, tema, formato, fecha } = {}) {
  db.logEvent({ postId, tipo: 'generando', detalle: feedback ? 'Aplicando cambios del cliente' : 'Claude está escribiendo el post' });
  let post = db.getPost(postId);
  const client = db.getClient(post.client_id);
  const input = buildInput(client, post.plataforma, { feedback, postId, tema, formato, fecha, previa: feedback ? post.salida : null });
  // Al regenerar se respeta la fecha que ya tenía el post.
  if (feedback && post.scheduled_at) input.fechaCalculada = input.historial.fecha_calculada = localDate(post.scheduled_at, config.timezone);
  const modo = modoDe(client, post.plataforma);
  const { out, errors } = await escribir(client, post.plataforma, input, { modo, feedback, aviso: (detalle) => db.logEvent({ postId, clientId: client.id, tipo: 'fuera_de_tema', detalle }) });
  if (!out.error) {
    const pedido = input.solicitud || post.salida?.pedido;
    Object.assign(out, { accion: input.accion === 'libre' ? accionDe(out) || post.salida?.accion : input.accion, especial: input.especial, ...(pedido ? { pedido } : {}) });
  }
  if (out.error) {
    db.updatePost(postId, { status: 'error_generacion', salida: out, error: (out.advertencias || []).join(' ') || out.error });
    db.logEvent({ postId, clientId: client.id, tipo: 'error_generacion', detalle: out.error });
    return db.getPost(postId);
  }
  const { visual, ...media } = await produceMedia(client, post, out, { feedback: feedback?.comentarios_del_cliente });
  const advertencias = [...(out.advertencias || []), ...errors.map((e) => `Validación: ${e}`)];
  if (visual?.respaldo && !config.mockLlm) advertencias.push('El animador no logró una pieza a tiempo; se usó el diseño de respaldo. Puedes pedir cambios para regenerarla.');
  const salida = { ...out, advertencias, visual };
  const scheduledAt = feedback && post.scheduled_at ? post.scheduled_at : zonedToUtc(input.fechaCalculada, horaDe(client, post.plataforma), config.timezone);

  let status;
  if (out.requiere_asset_real && !post.image_path && !post.video_path) status = 'necesita_asset';
  else if (needsApproval(modo) || errors.length) status = 'pendiente'; // con errores de validación nunca se publica solo
  else status = 'aprobado';

  post = db.updatePost(postId, {
    status, pilar: out.pilar_de_contenido, tema: out.tema, formato: out.formato_contenido, estructura: out.estructura, tipo_post: out.tipo_post, salida,
    variante: 0, copy_final: out.variantes_copy[0]?.copy ?? '', hashtags: out.variantes_copy[0]?.hashtags ?? [],
    alt_text: out.alt_text, scheduled_at: scheduledAt, error: null,
    ...(out.requiere_asset_real ? {} : media),
  });
  db.logEvent({ postId, clientId: client.id, tipo: feedback ? 'regenerado' : 'generado', detalle: `${out.tema} → ${db.STATUS[status]}` });
  if (status === 'aprobado') shareApproved(postId);
  return post;
}

// ------------------------------------------------------------ temas que pide el cliente
// El cliente puede dejar ideas ("un post sobre nuestra promoción de diciembre"): la siguiente
// publicación automática usa la primera de la lista y la quita cuando sale bien.
export const temasPendientes = (client) => (Array.isArray(client?.config?.temas_pendientes) ? client.config.temas_pendientes : []);
export function agregarTema(clientId, texto) {
  const t = String(texto || '').trim().replace(/\s+/g, ' ').slice(0, 400);
  if (t.length < 3) throw new Error('Escribe de qué quieres que trate la publicación.');
  const client = db.getClient(clientId);
  const lista = temasPendientes(client);
  if (lista.length >= 10) throw new Error('Ya tienes 10 ideas en espera. Espera a que salgan algunas o borra una.');
  db.updateClient(clientId, { config: { ...client.config, temas_pendientes: [...lista, { texto: t, fecha: new Date().toISOString() }] } });
  db.logEvent({ clientId, tipo: 'tema_pedido', detalle: t });
}
export function quitarTema(clientId, indice) {
  const client = db.getClient(clientId);
  const lista = temasPendientes(client).filter((_, i) => i !== Number(indice));
  db.updateClient(clientId, { config: { ...client.config, temas_pendientes: lista } });
}
function usarTema(clientId, texto) {
  const client = db.getClient(clientId);
  const lista = temasPendientes(client), i = lista.findIndex((t) => t.texto === texto);
  if (i >= 0) db.updateClient(clientId, { config: { ...client.config, temas_pendientes: lista.filter((_, j) => j !== i) } });
}

/** formato y fecha (AAAA-MM-DD): opcionales, para las publicaciones de una fecha del calendario. tema: lo que pidió el cliente para ESTA publicación. Sin tema, la automática toma la primera idea en espera. */
export async function generateForPlatform(clientId, plataforma, { force = false, tema = '', formato, fecha } = {}) {
  const client = db.getClient(clientId);
  if (!client) throw new Error('Cliente no existe');
  if (plataforma === 'tiktok') throw new Error('TikTok publica los videos de Instagram: se crea solo cuando apruebas un Reel.');
  if (!PLATFORM_RULES[plataforma]) throw new Error(`Plataforma no soportada: ${plataforma}`);
  if (!force && db.openPostFor(clientId, plataforma)) return null;
  const deLaLista = !tema && temasPendientes(client)[0]?.texto;
  const post = db.createPost({ client_id: clientId, plataforma, status: 'generando' });
  try {
    const r = await fillPost(post.id, { tema: tema || deLaLista || '', formato, fecha });
    if (deLaLista && r?.status !== 'error_generacion') usarTema(clientId, deLaLista);
    return r;
  } catch (e) {
    db.updatePost(post.id, { status: 'error_generacion', error: e.message });
    db.logEvent({ postId: post.id, clientId, tipo: 'error_generacion', detalle: e.message });
    // El tema que pidieron no se pierde: queda en la lista y lo toma el siguiente intento.
    if (tema && !temasPendientes(db.getClient(clientId)).some((t) => t.texto === tema)) { try { agregarTema(clientId, tema); } catch {} }
    throw e;
  }
}

// ------------------------------------------------------------ mismo contenido en otras redes
/** Cuando un post de Instagram queda aprobado, prepara su versión para Facebook/TikTok (si reusan Instagram). */
export function shareApproved(postId) {
  const ig = db.getPost(postId);
  if (!ig || ig.plataforma !== 'instagram' || ig.status !== 'aprobado') return [];
  const client = db.getClient(ig.client_id);
  const targets = db.PLATFORMS.filter((p) => reusesInstagram(client, p) && !db.sharedCopy(ig.id, p));
  for (const plataforma of targets) enqueue(`share-${ig.id}-${plataforma}`, () => shareTo(client, ig, plataforma).catch(() => {}));
  return targets;
}

async function shareTo(client, ig, plataforma) {
  if (db.sharedCopy(ig.id, plataforma)) return null;
  if (plataforma === 'tiktok' && !ig.video_path) {
    db.logEvent({ postId: ig.id, clientId: client.id, tipo: 'tiktok_omitido', detalle: 'TikTok solo lleva videos; este post no es Reel.' });
    return null;
  }
  const fecha = localDate(ig.scheduled_at || new Date().toISOString(), config.timezone);
  let scheduledAt = zonedToUtc(fecha, platformCfg(client, plataforma).hora || localTime(ig.scheduled_at, config.timezone), config.timezone);
  if (ig.scheduled_at && new Date(scheduledAt) < new Date()) scheduledAt = ig.scheduled_at; // esa hora ya pasó hoy: sale junto con Instagram
  const post = db.createPost({ client_id: client.id, plataforma, status: 'generando', scheduled_at: scheduledAt, origen_id: ig.id });
  db.logEvent({ postId: post.id, clientId: client.id, tipo: 'generando', detalle: `Adaptando el texto del Reel de Instagram para ${plataforma}` });
  try {
    const a = await adaptCaption({ plataforma, post: ig, client });
    // TikTok siempre pasa por aprobación: la persona elige privacidad e interacciones (lo exige TikTok).
    const status = plataforma === 'tiktok' || needsApproval(modoDe(client, plataforma)) || a.advertencias.length ? 'pendiente' : 'aprobado';
    db.updatePost(post.id, {
      status, pilar: ig.pilar, tema: ig.tema, formato: ig.formato, estructura: ig.estructura, tipo_post: ig.tipo_post,
      salida: { ...ig.salida, plataforma, variantes_copy: [{ copy: a.copy, hashtags: a.hashtags }], advertencias: a.advertencias, origen: `Instagram #${ig.id}` },
      variante: 0, copy_final: a.copy, hashtags: a.hashtags, alt_text: ig.alt_text,
      image_path: ig.image_path, video_path: ig.video_path, images: ig.images, error: null,
    });
    db.logEvent({ postId: post.id, clientId: client.id, tipo: 'generado', detalle: `Mismo contenido que Instagram #${ig.id} → ${db.STATUS[status]}` });
    return db.getPost(post.id);
  } catch (e) {
    db.updatePost(post.id, { status: 'error_generacion', error: e.message });
    db.logEvent({ postId: post.id, clientId: client.id, tipo: 'error_generacion', detalle: e.message });
    throw e;
  }
}

// ------------------------------------------------------------ acciones del cliente
export function approvePost(postId, { variante, copy, hashtags, fecha, hora, tiktok } = {}) {
  const post = db.getPost(postId);
  if (!['pendiente'].includes(post.status)) throw new Error(`No se puede aprobar un post en estado "${db.STATUS[post.status]}"`);
  if (post.plataforma === 'tiktok') {
    const t = tiktok || {};
    if (!t.privacy) throw new Error('TikTok: elige quién puede ver el video.');
    if (t.disclose && !t.brand_organic && !t.brand_content) throw new Error('TikTok: indica si es tu marca o contenido de marca, o desmarca "Revelar contenido comercial".');
    if (t.brand_content && t.privacy === 'SELF_ONLY') throw new Error('TikTok: el contenido de marca no puede ser "Solo yo".');
    db.updatePost(postId, { salida: { ...post.salida, tiktok: t } });
  }
  const v = post.salida?.variantes_copy?.[variante ?? post.variante];
  const patch = {
    variante: variante ?? post.variante,
    copy_final: (copy ?? v?.copy ?? post.copy_final).trim(),
    hashtags: hashtags ?? v?.hashtags ?? post.hashtags,
  };
  if (fecha) patch.scheduled_at = zonedToUtc(fecha, hora || '10:00', config.timezone);
  db.updatePost(postId, patch);
  if (!db.transitionPost(postId, 'pendiente', 'aprobado')) throw new Error('El post cambió de estado; recarga la página.');
  db.logEvent({ postId, clientId: post.client_id, tipo: 'aprobado', detalle: patch.scheduled_at || post.scheduled_at });
  shareApproved(postId);
  return db.getPost(postId);
}

export const DELETABLE = ['error', 'error_generacion', 'rechazado'];
/** Elimina un post que no se publicó (con error o rechazado) y sus archivos si nadie más los usa. */
export function deletePost(postId) {
  const post = db.getPost(postId);
  if (!post) return false;
  if (!DELETABLE.includes(post.status)) throw new Error('Solo se pueden eliminar posts con error o rechazados');
  for (const f of db.deletePost(postId)) { try { fs.rmSync(f, { force: true }); } catch { /* ya no estaba */ } }
  db.logEvent({ clientId: post.client_id, tipo: 'eliminado', detalle: `${post.plataforma} #${postId}: ${post.tema || ''}` });
  return true;
}

/** Un post que falló al publicar vuelve a aprobación (p. ej. para elegir otra privacidad en TikTok). */
export function backToReview(postId) {
  const post = db.getPost(postId);
  if (!db.transitionPost(postId, 'error', 'pendiente')) throw new Error('Solo se puede regresar a aprobación un post con error');
  db.updatePost(postId, { error: null });
  db.logEvent({ postId, clientId: post.client_id, tipo: 'regresado_a_aprobacion', detalle: post.error || '' });
}

export function rejectPost(postId, motivo = '') {
  const post = db.getPost(postId);
  if (!db.transitionPost(postId, ['pendiente', 'necesita_asset', 'aprobado'], 'rechazado')) throw new Error('No se puede rechazar en este estado');
  db.updatePost(postId, { feedback: motivo });
  db.logEvent({ postId, clientId: post.client_id, tipo: 'rechazado', detalle: motivo });
  // Si se rechaza el de Instagram, sus copias en Facebook/TikTok tampoco salen.
  for (const p of db.PLATFORMS) {
    const copia = db.sharedCopy(postId, p);
    if (copia && db.transitionPost(copia.id, ['pendiente', 'aprobado', 'error_generacion'], 'rechazado')) {
      db.logEvent({ postId: copia.id, clientId: post.client_id, tipo: 'rechazado', detalle: `Se rechazó el original de Instagram #${postId}` });
    }
  }
}

export function requestChanges(postId, comentarios) {
  const post = db.getPost(postId);
  if (!comentarios?.trim()) throw new Error('Escribe qué cambios quieres');
  if (!db.transitionPost(postId, ['pendiente', 'necesita_asset'], 'cambios_solicitados')) throw new Error('No se pueden pedir cambios en este estado');
  db.updatePost(postId, { feedback: comentarios });
  db.logEvent({ postId, clientId: post.client_id, tipo: 'cambios_solicitados', detalle: comentarios });
  enqueue(`regen-${postId}`, async () => {
    try {
      await fillPost(postId, { feedback: { propuesta_anterior: post.salida, comentarios_del_cliente: comentarios } });
    } catch (e) {
      db.updatePost(postId, { status: 'pendiente', error: `No se pudieron aplicar los cambios: ${e.message}` });
      db.logEvent({ postId, clientId: post.client_id, tipo: 'error_generacion', detalle: e.message });
    }
  });
}

/** El cliente sube la foto/video real que pidió el agente. */
export function attachAsset(postId, filePath, mimetype) {
  const post = db.getPost(postId);
  const client = db.getClient(post.client_id);
  const isVideo = mimetype.startsWith('video/');
  const jpg = isVideo ? null : ensureJpeg(filePath);
  const patch = isVideo ? { video_path: filePath, image_path: null, images: [] } : { image_path: jpg, video_path: null, images: [jpg] };
  db.updatePost(postId, patch);
  if (post.status === 'necesita_asset') {
    const next = needsApproval(modoDe(client, post.plataforma)) ? 'pendiente' : 'aprobado';
    db.transitionPost(postId, 'necesita_asset', next);
    if (next === 'aprobado') shareApproved(postId);
  }
  db.logEvent({ postId, clientId: post.client_id, tipo: 'asset_subido', detalle: path.basename(filePath) });
}

// ------------------------------------------------------------ publicación
export async function publishOne(postId) {
  if (!db.transitionPost(postId, ['aprobado', 'error'], 'publicando')) return null;
  const post = db.getPost(postId);
  const client = db.getClient(post.client_id);
  try {
    const res = await publishPost(post, client);
    db.updatePost(postId, { status: 'publicado', published_at: new Date().toISOString(), external_id: res.id, external_url: res.url, error: null });
    db.logEvent({ postId, clientId: client.id, tipo: 'publicado', detalle: `${post.plataforma}${res.dryRun ? ' (simulado)' : ''} ${res.url || res.id}` });
    // También a historias de Instagram (se apaga con "historias": false en la config de instagram).
    if (post.plataforma === 'instagram' && platformCfg(client, 'instagram').historias !== false) await publishStoryOf(postId);
  } catch (e) {
    db.updatePost(postId, { status: 'error', error: e.message });
    db.logEvent({ postId, clientId: client.id, tipo: 'error_publicacion', detalle: e.message });
  }
  return db.getPost(postId);
}

/** Sube a historias de Instagram un post ya publicado (también sirve para reintentar). Nunca lanza. */
const historiasEnCurso = new Set();
export async function publishStoryOf(postId) {
  const post = db.getPost(postId);
  if (!post || post.plataforma !== 'instagram' || historiasEnCurso.has(postId)) return false;
  historiasEnCurso.add(postId);
  const client = db.getClient(post.client_id);
  db.logEvent({ postId, clientId: client.id, tipo: 'historia_subiendo', detalle: 'Subiendo a historias' });
  try {
    const st = await publishStory(post, client);
    db.logEvent({ postId, clientId: client.id, tipo: 'historia_publicada', detalle: st.dryRun ? '(simulada)' : st.id });
    return true;
  } catch (e) {
    db.logEvent({ postId, clientId: client.id, tipo: 'historia_error', detalle: e.message });
    return false;
  } finally { historiasEnCurso.delete(postId); }
}

export async function publishDue(now = new Date()) {
  for (const p of db.duePosts(now.toISOString())) {
    const client = db.getClient(p.client_id);
    if (!client?.activo) continue;
    await publishOne(p.id);
  }
}

// ------------------------------------------------------------ competencia
export async function runCompetitorAnalysis(clientId) {
  const client = db.getClient(clientId);
  const competitors = db.listCompetitors(clientId);
  if (!competitors.length) throw new Error('Agrega al menos una cuenta de competencia');
  const creds = db.clientCredentials(client);
  const raw = config.mockLlm && !creds.meta ? { cuentas: [], errores: ['Modo de prueba sin credenciales'] } : await fetchCompetitors(creds.meta, competitors);
  const notas = competitors.filter((c) => c.notas).map((c) => `@${c.handle}: ${c.notas}`).join('\n');
  if (!raw.cuentas.length && !notas) throw new Error(`No se pudo leer ninguna cuenta. ${raw.errores.join(' · ')}`);
  const horarios = calcular(raw.cuentas, propios(clientId));
  const data = await analyzeCompetitors({ perfil: client.perfil, data: raw, notas, horarios });
  data.horarios = horarios; // números calculados aquí, no de la IA
  if (raw.errores.length) data.advertencias = [...(data.advertencias || []), ...raw.errores];
  db.saveCompetitorReport(clientId, data, raw);
  db.logEvent({ clientId, tipo: 'competencia_analizada', detalle: `${raw.cuentas.length} cuentas` });
  return data;
}

// ------------------------------------------------------------ ciclo automático
/** ¿La hora local cae en la ventana de generación? Formato "01-06" (de 1:00 a 5:59) o "22-04". */
export function inGenerationWindow(now = new Date(), ventana = config.horasGeneracion) {
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(String(ventana || '').trim());
  if (!m) return true; // sin ventana: a cualquier hora
  const [ini, fin] = [Number(m[1]), Number(m[2])];
  const h = Number(localTime(now, config.timezone).slice(0, 2));
  return ini <= fin ? h >= ini && h < fin : h >= ini || h < fin;
}

/** Piezas que todavía se pueden generar hoy (día local), contando todas las de todos los clientes. */
export function piecesLeftToday(now = new Date()) {
  const inicio = zonedToUtc(localDate(now, config.timezone), '00:00', config.timezone);
  return Math.max(0, config.maxPiezasDia - db.generatedSince(inicio));
}

/** Lo que toca generar, la publicación más próxima primero. */
export function generationCandidates(now = new Date()) {
  const out = [];
  for (const client of db.listClients().filter((c) => c.activo && tiene(c, 'redes'))) { // solo quien contrató redes
    for (const plataforma of db.PLATFORMS) {
      if (!platformCfg(client, plataforma).activo || reusesInstagram(client, plataforma)) continue;
      if (db.openPostFor(client.id, plataforma)) continue;
      const lastErr = db.lastGenerationErrorAt(client.id, plataforma);
      if (lastErr && (now - new Date(lastErr.replace(' ', 'T') + 'Z')) < 6 * 3600_000) continue; // no reintentar en bucle
      const slot = slotFor(client, plataforma, now);
      if (daysUntil(slot.scheduledAt, now) > config.leadDays) continue;
      out.push({ client, plataforma, scheduledAt: slot.scheduledAt });
    }
  }
  return out.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

let generating = false;
const kwPause = new Map();
const comPausa = new Map();
const cobrosPausa = new Map();
const correoPausa = new Map();
const carritoPausa = new Map(); const fuentePausa = new Map();
const slaPausa = new Map();
const acusesPausa = new Map(), traspasoPausa = new Map(), resumenPausa = new Map(), reservaPausa = new Map();
/** Al guardar los ajustes de comentarios, revisa de inmediato. */
export const resetComentariosPausa = (clientId) => comPausa.delete(clientId);
/** Al guardar credenciales nuevas, la palabra clave vuelve a intentar de inmediato. */
export const resetKeywordPause = (clientId) => kwPause.delete(clientId);
export async function tick(now = new Date()) {
  await publishDue(now);
  for (const client of db.listClients().filter((c) => c.activo)) {
    // Respuesta automática a la palabra clave (DM a quien comenta, p. ej. AGENTE).
    // Si falla (p. ej. token mal capturado), espera 30 min antes de reintentar en vez de cada minuto.
    if (client.config.respuesta_palabra_clave?.activo && tiene(client, 'redes') && !(kwPause.get(client.id) > now.getTime())) {
      enqueue(`kw-${client.id}`, () => processKeywordComments(client).catch((e) => {
        kwPause.set(client.id, Date.now() + 30 * 60_000);
        db.logEvent({ clientId: client.id, tipo: 'palabra_clave_error', detalle: `${e.message} (reintenta en 30 min)` });
      }));
    }
    // Agente de comentarios: cada 5 minutos (si falla, espera 30 min).
    if (tiene(client, 'comentarios') && comentarios.ajustes(client).activo && !comentarios.ajustes(client).pausado && !(comPausa.get(client.id) > now.getTime())) {
      comPausa.set(client.id, now.getTime() + 5 * 60_000);
      enqueue(`com-${client.id}`, () => comentarios.revisar(client, { now }).catch((e) => {
        comPausa.set(client.id, Date.now() + 30 * 60_000);
        db.logEvent({ clientId: client.id, tipo: 'comentario_error', detalle: `${e.message} (reintenta en 30 min)` });
      }));
    }
    // Campañas de WhatsApp aprobadas: unos cuantos mensajes por minuto, en horario y con tope diario.
    // Alertas de conversaciones esperando respuesta del equipo (cada 5 minutos).
    if (tiene(client, 'chat') && equipo.ajustes(client).alertas && !(slaPausa.get(client.id) > now.getTime())) {
      slaPausa.set(client.id, now.getTime() + 5 * 60_000);
      enqueue(`sla-${client.id}`, () => equipo.alertar(client, { ahora: now }).catch((e) => db.logEvent({ clientId: client.id, tipo: 'sla_error', detalle: e.message })));
    }
    // Traspasos del agente sin respuesta del equipo: se recuerdan cada media hora en horario (se revisa cada 5 min).
    if (tiene(client, 'chat') && traspasos.ajustes(client).activo && !(traspasoPausa.get(client.id) > now.getTime())) {
      traspasoPausa.set(client.id, now.getTime() + 5 * 60_000);
      enqueue(`tras-${client.id}`, () => traspasos.revisar(client, { ahora: now }).catch((e) => db.logEvent({ clientId: client.id, tipo: 'traspaso_error', detalle: e.message })));
    }
    // Acuses de noche (respuestas automáticas cortas desde el WhatsApp de una persona).
    if (acuses.activo(client) && !(acusesPausa.get(client.id) > now.getTime())) {
      enqueue(`acu-${client.id}`, () => acuses.revisar(client, { ahora: now }).catch((e) => { acusesPausa.set(client.id, Date.now() + 5 * 60_000); db.logEvent({ clientId: client.id, tipo: 'acuses_error', detalle: e.message }); }));
    }
    // Aviso del día de la reserva (Wi-Fi, manager, cómo llegar) a quien tiene reserva pagada hoy.
    if (avisosReserva.ajustes(client).activo && !(reservaPausa.get(client.id) > now.getTime())) {
      reservaPausa.set(client.id, now.getTime() + 5 * 60_000);
      enqueue(`resv-${client.id}`, () => avisosReserva.revisar(client, { ahora: now }).catch((e) => db.logEvent({ clientId: client.id, tipo: 'aviso_reserva_error', detalle: e.message })));
    }
    // Resumen de la mañana para el equipo (correo y WhatsApp).
    if (tiene(client, 'chat') && resumenDiario.ajustes(client).activo && !(resumenPausa.get(client.id) > now.getTime())) {
      resumenPausa.set(client.id, now.getTime() + 5 * 60_000);
      enqueue(`res-${client.id}`, () => resumenDiario.revisar(client, { ahora: now }).catch((e) => db.logEvent({ clientId: client.id, tipo: 'resumen_error', detalle: e.message })));
    }
    // Cobros por chat: cada 2 minutos se pregunta al proveedor si ya pagaron.
    if (cobros.listo(client) && !(cobrosPausa.get(client.id) > now.getTime())) {
      cobrosPausa.set(client.id, now.getTime() + 2 * 60_000);
      enqueue(`cob-${client.id}`, () => cobros.revisar(client, { ahora: now }).then(() => pedidos.sincronizarPagos(client)).catch((e) => db.logEvent({ clientId: client.id, tipo: 'cobro_error', detalle: e.message })));
    }
    // Pedidos por chat: el catálogo del sistema del cliente (CRM/ERP, hoja, Shopify) se copia al panel cada X minutos.
    if (pedidos.tocaSincronizar(client, now.getTime()) && !(fuentePausa.get(client.id) > now.getTime())) {
      fuentePausa.set(client.id, now.getTime() + 5 * 60_000);
      enqueue(`cat-${client.id}`, () => pedidos.sincronizarFuente(client).catch(() => { /* queda en el estado de la fuente */ }));
    }
    // Carritos abandonados: cada 5 minutos se recuerda a quien dejó su compra a medias.
    if (carritos.ajustes(client).activo && !(carritoPausa.get(client.id) > now.getTime())) {
      carritoPausa.set(client.id, now.getTime() + 5 * 60_000);
      enqueue(`cart-${client.id}`, () => carritos.revisar(client).catch((e) => db.logEvent({ clientId: client.id, tipo: 'carrito_error', detalle: e.message })));
    }
    // Correo: cada 2 minutos se revisa el buzón; si falla (contraseña, servidor), se espera 30 min.
    if (correo.listo(client) && !(correoPausa.get(client.id) > now.getTime())) {
      correoPausa.set(client.id, now.getTime() + 2 * 60_000);
      enqueue(`mail-${client.id}`, () => correo.revisar(client).catch((e) => { correoPausa.set(client.id, Date.now() + 30 * 60_000); db.logEvent({ clientId: client.id, tipo: 'correo_error', detalle: `${e.message} (reintenta en 30 min)` }); }));
    }
    if (recordatorios.ajustes(client).activo) enqueue(`rec-${client.id}`, () => recordatorios.enviar(client, { ahora: now }).catch((e) => db.logEvent({ clientId: client.id, tipo: 'recordatorio_error', detalle: e.message })));
    if (tiene(client, 'chat')) enqueue(`dif-${client.id}`, () => difusion.enviarPendientes(client, { ahora: now }).catch((e) => db.logEvent({ clientId: client.id, tipo: 'difusion_error', detalle: e.message })));
    // Reels aprobados que todavía no tienen su copia en Facebook/TikTok (p. ej. aprobados antes de activar la opción).
    for (const p of db.listPosts({ clientId: client.id, statuses: ['aprobado'], limit: 50 })) shareApproved(p.id);
    // Aviso al cliente de lo que tiene por revisar (un correo al día como máximo).
    enqueue(`aviso-${client.id}`, () => notifyClient(client, new Date()).catch((e) =>
      db.logEvent({ clientId: client.id, tipo: 'aviso_error', detalle: e.message })));
    // Métricas de redes (una vez al día) y reporte del mes anterior (día 1, 9:00).
    enqueue(`metricas-${client.id}`, () => recolectarSiToca(client, now).catch((e) => db.logEvent({ clientId: client.id, tipo: 'metricas_error', detalle: e.message })));
    enqueue(`reporte-${client.id}`, () => enviarReporteSiToca(client, now, { send: sendMail, armar: reporteCorreo }).catch((e) => db.logEvent({ clientId: client.id, tipo: 'reporte_error', detalle: e.message })));
    // Análisis de competencia periódico (no abre el navegador; puede correr a cualquier hora).
    const report = db.latestCompetitorReport(client.id);
    const stale = !report || daysUntil(report.created_at.replace(' ', 'T') + 'Z', now) < -config.competitorRefreshDays;
    if (stale && db.listCompetitors(client.id).length) {
      enqueue(`comp-${client.id}`, () => runCompetitorAnalysis(client.id).catch((e) =>
        db.logEvent({ clientId: client.id, tipo: 'competencia_error', detalle: e.message })));
    }
  }
  // Blog: también de madrugada, un artículo a la vez (no abre el navegador, va aparte de los posts).
  if (inGenerationWindow(now)) tickBlog(now).catch((e) => console.error('[blog]', e.message));
  // Generación: pocas piezas al día y de madrugada, una a la vez (cada render usa ~750 MB).
  if (generating || !inGenerationWindow(now) || piecesLeftToday(now) <= 0) return;
  const next = generationCandidates(now)[0];
  if (!next) return;
  generating = true;
  const queued = enqueue(`gen-${next.client.id}-${next.plataforma}`, () => generateForPlatform(next.client.id, next.plataforma)
    .catch(() => {}).finally(() => { generating = false; }));
  if (!queued) generating = false;
}

export function startScheduler() {
  const run = () => tick().catch((e) => console.error('[programador]', e));
  setTimeout(run, 2000);
  return setInterval(run, config.schedulerIntervalSec * 1000);
}
