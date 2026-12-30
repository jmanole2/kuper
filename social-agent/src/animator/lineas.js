// Líneas gráficas: diseños terminados que siempre salen bien. La IA solo escribe los textos; aquí no programa nada.
// Cada línea sirve para video, carrusel e imagen, con cualquier paleta de la marca. Leen K.content (escenas o slides).
const BASE = String.raw`
const U = K.U, W = K.W, H = K.H, sf = K.safe, B = K.brand;
const porLuz = [...B.colors, B.bg, B.light].sort((a, b) => K.lum(a) - K.lum(b));
const TINTA = K.lum(porLuz[0]) < 0.06 ? porLuz[0] : '#0B0B10', PAPEL = K.lum(porLuz[porLuz.length - 1]) > 0.7 ? porLuz[porLuz.length - 1] : '#F6F3EE';
const VIVOS = [...new Set([B.primary, B.accent, B.accent2])].filter((c) => K.lum(c) > 0.04 && K.lum(c) < 0.85);
if (!VIVOS.length) VIVOS.push(B.primary);
const sobre = (c) => (K.contrast(c, '#ffffff') >= 3 ? PAPEL : TINTA);
const dos = (i) => String(i).padStart(2, '0');
const palabras = (s) => String(s || '').split(/\s+/).filter(Boolean).length;
const FIESTA = /a(ñ|n)o nuevo|nuevo a(ñ|n)o|navidad|felices fiestas|feliz 20\d\d/i.test(JSON.stringify(K.content));
/** Los cuadros de la pieza: { h, b, tipo }. En video el último es el cierre con logo. */
function cuadros() {
  const c = K.content;
  if (K.kind === 'imagen') return [{ h: c.titular || c.headline || c.tema || '', b: c.apoyo || '', tipo: 'portada' }];
  if (K.kind === 'carrusel') return (c.slides || []).map((s, i, a) => ({ h: s.titulo, b: s.texto, tipo: i === 0 ? 'portada' : i === a.length - 1 ? 'cierre' : 'cuerpo' }));
  return (c.escenas || []).map((s, i) => ({ h: s.titular, b: s.apoyo, tipo: i === 0 ? 'portada' : 'cuerpo' })).concat([{ h: c.cierre || c.cta || B.name, b: '', tipo: 'cierre' }]);
}
const Q = cuadros(), N = Q.length;
// Tiempo de cada cuadro según lo que hay que leer.
const pesos = Q.map((q) => 1.5 + palabras(q.h) * 0.3 + palabras(q.b) * 0.24), suma = pesos.reduce((a, b) => a + b, 0);
let ac = 0; Q.forEach((q, i) => { q.t0 = ac; ac += (pesos[i] / suma) * K.duration; q.t1 = ac; });
/** Dibuja el cuadro que toca: f(q, i, entra 0..1, sale 0..1, avance total 0..1). */
function cada(t, f) {
  if (K.kind !== 'video') { const i = K.kind === 'carrusel' ? K.slide : 0; f(Q[i] || Q[0], i, 1, 0, N > 1 ? i / (N - 1) : 0.35); return; }
  const i = Math.max(0, Q.findIndex((q) => t < q.t1)), q = Q[i];
  f(q, i, K.seg(t, q.t0, q.t0 + 1), i === N - 1 ? 0 : K.tween(t, q.t1 - 0.28, q.t1, K.ease.inCubic), t / K.duration);
}
// Índice "continuo": en video pasa suave de un cuadro a otro (para mover fondos).
const idx = (t) => { if (K.kind !== 'video') return K.kind === 'carrusel' ? K.slide : 0; let v = 0; Q.forEach((q, i) => { if (i) v += K.tween(t, q.t0 - 0.35, q.t0 + 0.55, K.ease.inOutCubic); }); return v; };
// Ajusta el texto y luego reparte los renglones parejos (sin una palabra sola al final).
function T(txt, o) {
  if (!txt) return null;
  const b = K.fit(txt, { min: 30 * U, ...o }); if (b.overflow || b.lines.length < 2) return b;
  let mejor = b; const o2 = { min: 30 * U, ...o, max: b.size };
  for (let w = o.maxW * 0.97; w > o.maxW * 0.5; w -= o.maxW * 0.03) { const c = K.fit(txt, { ...o2, maxW: w }); if (c.overflow || c.lines.length !== b.lines.length || c.size < b.size - 1) break; mejor = c; }
  return mejor;
}
const medir = (f) => Q.map((q, i) => f(q, i));
const texto = (ctx, bl, x, y, p, color, o) => { if (bl) K.drawText(ctx, bl, x, y, { p: K.clamp(p), color, style: 'rise', spread: 0.5, ...o }); };
/** Renglón de arriba: marca a la izquierda y avance a la derecha. */
function renglon(ctx, i, color, o = {}) {
  ctx.save(); ctx.fillStyle = color; ctx.textBaseline = 'middle'; const y = sf.top + 24 * U;
  if (o.logo !== false) K.logo(ctx, sf.left, y - 25 * U, 50 * U, { on: o.on || B.bg });
  ctx.font = K.font(500, 28 * U, B.fontBody); ctx.textAlign = 'right';
  if (K.kind === 'carrusel') ctx.fillText(dos(i + 1) + ' / ' + dos(N), sf.right, y);
  ctx.restore();
}
function flecha(ctx, x, y, l, color, w = 3 * U) { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + l, y); ctx.moveTo(x + l - 16 * U, y - 16 * U); ctx.lineTo(x + l, y); ctx.lineTo(x + l - 16 * U, y + 16 * U); ctx.stroke(); ctx.restore(); }
/** Fuegos artificiales finos, solo en piezas de fiestas. */
function fiesta(ctx, t, colores, zona) {
  if (!FIESTA) return; const r = K.rand(17), tt = K.kind === 'video' ? t : 3.1;
  ctx.save(); ctx.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    const cx = K.lerp(zona[0], zona[2], r()) * W, cy = K.lerp(zona[1], zona[3], r()) * H, R = (120 + r() * 170) * U, col = colores[k % colores.length], n = 22 + Math.floor(r() * 12);
    const f = K.kind === 'video' ? ((tt * 0.42 + r()) % 1) : 0.4 + r() * 0.3, e = K.ease.outCubic(f), a = Math.pow(1 - f, 0.8);
    for (let j = 0; j < n; j++) {
      const g = (j / n) * Math.PI * 2, L = R * (0.75 + 0.25 * Math.sin(j * 7.3)), x1 = cx + Math.cos(g) * L * e, y1 = cy + Math.sin(g) * L * e + 50 * U * f * f, k0 = Math.max(0, e - 0.3);
      ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 2.4 * U; ctx.beginPath(); ctx.moveTo(cx + Math.cos(g) * L * k0, cy + Math.sin(g) * L * k0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x1, y1, 3.6 * U, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}
`;

// 1) LUZ — oscuro, vidrio acanalado con luz de color detrás. El estilo editorial con el que empezó la marca.
const LUZ = String.raw`
const MW = sf.width, BL = medir((q) => q.tipo === 'cierre'
  ? { h: T(q.h, { maxW: MW, maxH: H * 0.24, max: 118 * U, weight: 400, lineHeight: 1.02 }), b: T(q.b, { maxW: MW * 0.85, maxH: H * 0.14, max: 42 * U, weight: 400, lineHeight: 1.3, tracking: 0, family: B.fontBody }) }
  : { h: T(q.h, { maxW: MW, maxH: H * (q.tipo === 'portada' ? 0.3 : 0.25), max: (q.tipo === 'portada' ? 148 : 112) * U, weight: 400, lineHeight: 0.99 }), b: T(q.b, { maxW: MW * 0.88, maxH: H * 0.17, max: 48 * U, weight: 400, lineHeight: 1.3, tracking: 0, family: B.fontBody }) });
const C1 = VIVOS[0], C2 = VIVOS[1] || C1, NEGRO = K.mix(TINTA, '#000000', 0.35);
function draw(ctx, t) {
  const v = idx(t), k = N > 1 ? v / (N - 1) : 0.3, corte = H * (H > W * 1.6 ? 0.5 : 0.5);
  ctx.fillStyle = NEGRO; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const gx = W * (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(v * 1.9 + 0.6))), gy = corte * 0.62;
  const mancha = (x, y, r, c, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, K.rgba(c, a)); g.addColorStop(0.45, K.rgba(c, a * 0.42)); g.addColorStop(1, K.rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  mancha(gx + Math.sin(t * 0.5) * 40 * U, gy, 780 * U, C1, 0.85); mancha(W - gx, gy * 0.5 + Math.cos(t * 0.4) * 30 * U, 560 * U, C2, 0.5); ctx.globalCompositeOperation = 'source-over'; mancha(gx, gy + 40 * U, 330 * U, K.mix(C1, '#ffffff', 0.45), 0.7); mancha(gx, gy + 60 * U, 130 * U, '#ffffff', 0.55);
  ctx.restore();
  K.fluted(ctx, 0, 0, W, corte, { ribs: 14, amp: 34 * U, blur: 5 * U, shade: 0.3, phase: v * 1.4 + t * 0.12 });
  const g = ctx.createLinearGradient(0, corte * 0.52, 0, corte); g.addColorStop(0, K.rgba(NEGRO, 0)); g.addColorStop(1, NEGRO); ctx.fillStyle = g; ctx.fillRect(0, corte * 0.52, W, H);
  const s = ctx.createLinearGradient(0, 0, 0, sf.top + 130 * U); s.addColorStop(0, K.rgba(NEGRO, 0.75)); s.addColorStop(1, K.rgba(NEGRO, 0)); ctx.fillStyle = s; ctx.fillRect(0, 0, W, sf.top + 130 * U);
  fiesta(ctx, t, ['#ffffff', K.mix(C2, '#ffffff', 0.5), '#FFD98A'], [0.12, 0.14, 0.88, 0.4]);
  cada(t, (q, i, e, x) => {
    renglon(ctx, i, '#ffffff', { on: NEGRO });
    const b = BL[i], alto = b.h.height + (b.b ? b.b.height + 34 * U : 0), pie = K.kind === 'video' ? 0 : 74 * U;
    const y = sf.bottom - pie - alto;
    ctx.save(); ctx.globalAlpha = 1 - x; ctx.translate(0, -30 * U * x);
    texto(ctx, b.h, sf.left, y, e * 1.25, '#ffffff', { style: 'blur' });
    texto(ctx, b.b, sf.left, y + b.h.height + 34 * U, e * 1.4 - 0.4, 'rgba(255,255,255,0.74)', { style: 'blur' });
    ctx.restore();
    if (pie) { K.hairline(ctx, sf.left, sf.bottom, sf.right, sf.bottom, { alpha: 0.22 }); K.hairline(ctx, sf.left, sf.bottom, sf.left + sf.width * (N > 1 ? (i + 1) / N : 0.2), sf.bottom, { alpha: 1, width: 4 * U, color: C1 }); }
  });
  if (K.kind === 'video') { const y = sf.bottom + 46 * U; K.hairline(ctx, sf.left, y, sf.right, y, { alpha: 0.22 }); K.hairline(ctx, sf.left, y, sf.right, y, { alpha: 1, width: 4 * U, color: C1, p: t / K.duration }); }
  K.grain(ctx, 0.07);
}
`;

// 2) COLOR — cartel: un color sólido por cuadro, letra enorme y un asterisco gigante recortado.
const COLOR = String.raw`
const FONDOS = [VIVOS[0], TINTA, VIVOS[1] || PAPEL, PAPEL, VIVOS[2] || VIVOS[0]].filter((c, i, a) => a.indexOf(c) === i);
const fondoDe = (i) => (i === N - 1 && N > 1 ? FONDOS[0] : FONDOS[i % FONDOS.length] === FONDOS[0] && i === N - 2 ? FONDOS[1] : FONDOS[i % FONDOS.length]);
const BL = medir((q) => ({ h: T(q.h, { maxW: sf.width, maxH: H * (H > W * 1.6 ? 0.36 : 0.42), max: (q.tipo === 'portada' ? 190 : 150) * U, weight: 600, lineHeight: 0.95, tracking: -0.04 }), b: T(q.b, { maxW: sf.width * 0.78, maxH: H * 0.18, max: 46 * U, weight: 500, lineHeight: 1.25, tracking: 0, family: B.fontBody }) }));
const DONDE = [[0.93, 0.8, 1], [0.9, 0.78, 0.82], [0.97, 0.7, 1.1], [0.86, 0.86, 0.9], [1.0, 0.8, 1.05]];
function cuadro(ctx, t, q, i, e, x) {
  const f = fondoDe(i), c = sobre(f), d = DONDE[i % DONDE.length], R = 430 * U * d[2], tinte = K.lum(f) > 0.4 ? K.mix(f, TINTA, 0.13) : K.mix(f, PAPEL, K.lum(f) < 0.03 ? 0.14 : 0.22);
  ctx.fillStyle = f; ctx.fillRect(0, 0, W, H);
  K.asterisk(ctx, d[0] * W, (H > W * 1.6 ? d[1] - 0.08 : d[1]) * H, R * K.lerp(0.7, 1, K.ease.outCubic(e)), { color: tinte, arms: 8, w: R * 0.23, rot: t * 0.12 + i * 0.4 });
  fiesta(ctx, t, [c, K.mix(c, f, 0.4)], [0.4, 0.46, 0.92, 0.6]);
  renglon(ctx, i, c, { on: f });
  const b = BL[i], y = sf.top + 150 * U;
  ctx.save(); ctx.globalAlpha = 1 - x;
  texto(ctx, b.h, sf.left, y, e * 1.3, c, { by: 'lines', style: 'mask' });
  if (b.b) texto(ctx, b.b, sf.left, sf.bottom - b.b.height, e * 1.5 - 0.5, c);
  else if (K.kind === 'carrusel' && q.tipo !== 'cierre') flecha(ctx, sf.left, sf.bottom - 20 * U, 110 * U, c, 5 * U);
  ctx.restore();
}
function draw(ctx, t) {
  if (K.kind !== 'video') return cada(t, (q, i, e, x) => cuadro(ctx, t, q, i, e, x));
  const i = Math.max(0, Q.findIndex((q) => t < q.t1)), q = Q[i], e = K.seg(t, q.t0, q.t0 + 0.9);
  // El color nuevo sube como un telón sobre el anterior.
  const tel = i ? K.tween(t, q.t0, q.t0 + 0.5, K.ease.inOutCubic) : 1;
  if (tel < 1) cuadro(ctx, t, Q[i - 1], i - 1, 1, 0);
  ctx.save(); ctx.beginPath(); ctx.rect(0, H * (1 - tel), W, H); ctx.clip(); cuadro(ctx, t, q, i, i ? K.clamp(e * 1.3 - 0.3) : e, 0); ctx.restore();
}
`;

// 3) PAPEL — claro, editorial: mosaico geométrico con los colores de la marca y letra en tinta.
const PAPEL_L = String.raw`
const alto = H > W * 1.6, COL = alto ? 4 : 5, FIL = alto ? 3 : 2, LADO = W / COL;
const CREMA = K.mix(PAPEL, '#ffffff', 0.15), PAL = [...VIVOS, TINTA];
const BL = medir((q) => ({ h: T(q.h, { maxW: sf.width, maxH: H * (q.tipo === 'portada' ? 0.27 : 0.24), max: (q.tipo === 'portada' ? 172 : 136) * U, weight: 500, lineHeight: 0.98, tracking: -0.035 }), b: T(q.b, { maxW: sf.width * 0.9, maxH: H * 0.15, max: 46 * U, weight: 400, lineHeight: 1.32, tracking: 0, family: B.fontBody }) }));
// Cada casilla: figura, giro, color de la figura y color de fondo (null = papel).
const DIS = [['cuarto', 0, 0, 1], ['aster', 0, 3, null], ['medio', 1, 1, null], ['circulo', 0, 2, 3], ['hoja', 0, 0, null], ['barras', 1, 3, null], ['cuarto', 2, 2, 0], ['circulo', 0, 1, null], ['hoja', 1, 3, 1], ['cuarto', 3, 0, null], ['medio', 0, 2, null], ['aster', 0, 0, 1]];
function pieza(ctx, tipo, x, y, l, c, giro) {
  ctx.save(); ctx.translate(x + l / 2, y + l / 2); ctx.rotate(giro * Math.PI / 2); ctx.fillStyle = c; ctx.beginPath(); const m = l / 2;
  if (tipo === 'cuarto') { ctx.moveTo(-m, -m); ctx.arc(-m, -m, l, 0, Math.PI / 2); ctx.closePath(); ctx.fill(); }
  else if (tipo === 'circulo') { ctx.arc(0, 0, m * 0.82, 0, 7); ctx.fill(); }
  else if (tipo === 'medio') { ctx.arc(-m, 0, m, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, m, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); }
  else if (tipo === 'barras') { for (let i = 0; i < 4; i++) ctx.fillRect(-m, -m + (i * l) / 4, l, l / 8); }
  else if (tipo === 'hoja') { ctx.moveTo(-m, -m); ctx.arc(-m, m, l, -Math.PI / 2, 0); ctx.arc(m, -m, l, Math.PI / 2, Math.PI); ctx.closePath(); ctx.fill(); }
  else if (tipo === 'aster') K.asterisk(ctx, 0, 0, m * 0.8, { color: c, arms: 8, w: l * 0.13 });
  ctx.restore();
}
function mosaico(ctx, t, v, y0) {
  for (let f = 0; f < FIL; f++) for (let c = 0; c < COL; c++) {
    const id = f * COL + c, [fig, giro0, c1, c2] = DIS[id % DIS.length], entra = K.kind === 'video' ? K.tween(t, 0.1 + (c + f) * 0.07, 0.8 + (c + f) * 0.07) : 1;
    const paso = Math.floor(v + 0.0001), fr = v - paso, x = c * LADO, y = y0 + f * LADO;
    const pal = [PAL[0], PAL[1 % PAL.length], PAL[2 % PAL.length], TINTA], col = pal[c1], f2 = c2 === null ? null : pal[c2] === col ? K.mix(col, CREMA, 0.6) : pal[c2];
    ctx.save(); ctx.globalAlpha = entra; ctx.beginPath(); ctx.rect(x, y, LADO + 0.5, LADO + 0.5); ctx.clip();
    if (f2) { ctx.fillStyle = f2; ctx.fillRect(x, y, LADO + 0.5, LADO + 0.5); }
    pieza(ctx, fig, x, y, LADO, col, giro0 + (id % 3 ? paso + K.ease.inOutCubic(fr) : -paso - K.ease.inOutCubic(fr)) + (1 - entra));
    ctx.restore();
  }
}
function draw(ctx, t) {
  ctx.fillStyle = CREMA; ctx.fillRect(0, 0, W, H);
  mosaico(ctx, t, idx(t), H - FIL * LADO);
  cada(t, (q, i, e, x) => {
    renglon(ctx, i, TINTA, { on: CREMA });
    const b = BL[i], y = sf.top + 110 * U;
    ctx.save(); ctx.globalAlpha = 1 - x; ctx.translate(-24 * U * x, 0);
    texto(ctx, b.h, sf.left, y, e * 1.25, TINTA, { by: 'lines', style: 'mask' });
    texto(ctx, b.b, sf.left, y + b.h.height + 36 * U, e * 1.4 - 0.4, K.mix(TINTA, CREMA, 0.28));
    ctx.restore();
  });
}
`;

// 4) ECLIPSE — un disco enorme con borde de luz que se mueve de cuadro en cuadro; el texto al centro.
const ECLIPSE = String.raw`
const C1 = VIVOS[0], C2 = VIVOS[1] || C1, NEGRO = K.mix(TINTA, '#000000', 0.45);
const BL = medir((q) => ({ h: T(q.h, { maxW: (q.tipo === 'cierre' ? 0.64 : 0.7) * W, maxH: H * 0.26, max: (q.tipo === 'portada' ? 144 : 116) * U, weight: 400, lineHeight: 1, tracking: -0.035 }), b: T(q.b, { maxW: W * 0.64, maxH: H * 0.15, max: 46 * U, weight: 400, lineHeight: 1.32, tracking: 0, family: B.fontBody }) }));
// El disco nunca cruza el texto: asoma por abajo (texto arriba) o por arriba (texto abajo), y al final lo rodea.
const RR = 0.68, ABAJO = (x) => [x, 0.69 + (RR * W) / H, RR, 0], ARRIBA = (x) => [x, 0.33 - (RR * W) / H, RR, 1], LUGAR = [ABAJO(0.5), ARRIBA(0.66), ABAJO(0.3), ARRIBA(0.4), ABAJO(0.72)];
const FIN = [0.5, 0.5, 0.46, 2], pos = (i) => (i === N - 1 && N > 1 ? FIN : LUGAR[i % LUGAR.length]);
const centro = (i) => [(sf.top + 80 * U + 0.67 * H) / 2, (0.36 * H + sf.bottom) / 2, H / 2][pos(i)[3]];
function disco(ctx, x, y, R, giro) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const h = ctx.createRadialGradient(x, y, R * 0.8, x, y, R * 1.75); h.addColorStop(0, K.rgba(C1, 0)); h.addColorStop(0.2, K.rgba(C1, 0.55)); h.addColorStop(0.5, K.rgba(C2, 0.16)); h.addColorStop(1, K.rgba(C2, 0)); ctx.fillStyle = h; ctx.fillRect(0, 0, W, H); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); const d = ctx.createRadialGradient(x, y, R * 0.2, x, y, R); d.addColorStop(0, NEGRO); d.addColorStop(0.72, NEGRO); d.addColorStop(1, K.mix(NEGRO, C1, 0.5)); ctx.fillStyle = d; ctx.fill(); ctx.clip();
  ctx.globalCompositeOperation = 'lighter'; const lx = x + Math.cos(giro) * R * 0.98, ly = y + Math.sin(giro) * R * 0.98, l = ctx.createRadialGradient(lx, ly, 0, lx, ly, R * 0.95); l.addColorStop(0, K.rgba(K.mix(C1, '#ffffff', 0.35), 0.75)); l.addColorStop(0.35, K.rgba(C1, 0.28)); l.addColorStop(1, K.rgba(C1, 0)); ctx.fillStyle = l; ctx.fillRect(x - R, y - R, R * 2, R * 2); ctx.restore();
  // Filo brillante, más intenso del lado de la luz.
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const [an, w, a, bl] of [[1.25, 16, 0.35, 16], [0.95, 7, 0.7, 5], [0.7, 3, 1, 0]]) { ctx.filter = bl ? 'blur(' + bl * U + 'px)' : 'none'; ctx.strokeStyle = K.rgba(bl > 10 ? C1 : '#ffffff', a); ctx.lineWidth = w * U; ctx.beginPath(); ctx.arc(x, y, R, giro - an, giro + an); ctx.stroke(); }
  ctx.restore();
}
function draw(ctx, t) {
  const v = idx(t), a = Math.min(N - 1, Math.floor(v + 0.0001)), b0 = Math.min(N - 1, a + 1), k = v - a, p = pos(a), q2 = pos(b0), m = (j) => K.lerp(p[j], q2[j], k);
  ctx.fillStyle = NEGRO; ctx.fillRect(0, 0, W, H);
  const x = m(0) * W, y = m(1) * H, R = m(2) * W, hacia = Math.atan2(H / 2 - y || -1, W / 2 - x || 0.001);
  disco(ctx, x, y + Math.sin(t * 0.7) * 8 * U, R, (N > 1 && v > N - 1.5 ? K.lerp(hacia, -Math.PI / 2, K.clamp(v - (N - 2))) : hacia) + Math.sin(t * 0.3) * 0.15);
  fiesta(ctx, t, ['#ffffff', K.mix(C1, '#ffffff', 0.45), '#FFD98A'], [0.1, 0.12, 0.9, 0.34]);
  cada(t, (q, i, e, sale) => {
    renglon(ctx, i, '#ffffff', { on: NEGRO });
    const b = BL[i], h = b.h.height + (b.b ? b.b.height + 38 * U : 0), y0 = centro(i) - h / 2, cx = W / 2;
    ctx.save(); ctx.globalAlpha = 1 - sale;
    texto(ctx, b.h, cx, y0, e * 1.25, '#ffffff', { style: 'blur', align: 'center' });
    texto(ctx, b.b, cx, y0 + b.h.height + 38 * U, e * 1.4 - 0.4, 'rgba(255,255,255,0.78)', { style: 'blur', align: 'center' });
    ctx.restore();
  });
  K.grain(ctx, 0.07);
}
`;

const arma = (nombre, txt, codigo) => ({ nombre, txt, codigo: `${BASE}\n${codigo}` });
/** La siguiente línea: entre las elegidas por la marca, la que lleva más tiempo sin salir. Con `cambiar`, una distinta a la última. */
export function elegirLinea(perfil, anteriores = [], { actual = null, comentario = '' } = {}) {
  const mias = (perfil?.lineas_graficas || []).filter((l) => LINEAS[l]);
  if (!mias.length) return null;
  const c = String(comentario).toLowerCase(), pedida = c && Object.keys(LINEAS).find((l) => new RegExp(`(l[ií]nea|diseño|estilo)\\s+(gr[aá]fica\\s+)?["“]?${l}\\b`).test(c));
  if (pedida) return pedida;
  if (comentario && actual && !/diseñ|estilo|fondo|\bfe[oa]s?\b|visual|l[ií]nea gr/.test(c)) return LINEAS[actual] ? actual : mias[0];
  const usadas = anteriores.map((a) => a.linea), hace = (l) => { const i = usadas.indexOf(l); return i < 0 ? 99 : i; };
  return [...mias].filter((l) => mias.length < 2 || l !== (actual || usadas[0])).sort((a, b) => hace(b) - hace(a))[0];
}

export const LINEAS = {
  luz: arma('Luz', 'Fondo oscuro con vidrio y luz de color', LUZ),
  color: arma('Color', 'Colores sólidos con letra enorme', COLOR),
  papel: arma('Papel', 'Fondo claro con figuras geométricas', PAPEL_L),
  eclipse: arma('Eclipse', 'Oscuro con un disco de luz y texto al centro', ECLIPSE),
};
