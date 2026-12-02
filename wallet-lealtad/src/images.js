import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT, config } from './config.js';

const ASSETS = path.join(ROOT, 'assets');
const asset = (name) => path.join(ASSETS, name);
const cache = new Map();

async function memo(key, fn) {
  if (!cache.has(key)) cache.set(key, fn().catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key);
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
export const cssRgb = (hex) => { const { r, g, b } = hexToRgb(hex); return `rgb(${r}, ${g}, ${b})`; };

/** Sello "vacío": usa assets/stamp-empty.png o genera una versión gris y translúcida del sello. */
async function emptyStamp(size) {
  if (fs.existsSync(asset('stamp-empty.png'))) {
    return sharp(asset('stamp-empty.png')).resize(size, size, { fit: 'contain', background: '#0000' }).png().toBuffer();
  }
  const { data, info } = await sharp(asset('stamp.png'))
    .resize(size, size, { fit: 'contain', background: '#0000' })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const y = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    const grey = Math.round(y * 0.2 + 150);
    data[i] = data[i + 1] = data[i + 2] = grey;
    data[i + 3] = Math.round(data[i + 3] * 0.9);
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

/** Tira con la cuadrícula de sellos: `filled` de `config.stampsPerCard` marcados. */
export function stampStrip(filled, width, height) {
  return memo(`strip:${filled}:${width}x${height}`, async () => {
    const total = config.stampsPerCard;
    const rows = total > 6 ? 2 : 1;
    const cols = Math.ceil(total / rows);
    const padX = Math.round(width * 0.04);
    const padY = Math.round(height * 0.06);
    const cellW = (width - padX * 2) / cols;
    const cellH = (height - padY * 2) / rows;
    const size = Math.floor(Math.min(cellW, cellH) * 0.86);
    const [on, off] = await Promise.all([
      sharp(asset('stamp.png')).resize(size, size, { fit: 'contain', background: '#0000' }).png().toBuffer(),
      emptyStamp(size),
    ]);
    const layers = [];
    for (let i = 0; i < total; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const inRow = row === rows - 1 ? total - cols * (rows - 1) : cols;
      const offsetX = ((cols - inRow) * cellW) / 2; // centra la última fila si queda incompleta
      layers.push({
        input: i < filled ? on : off,
        left: Math.round(padX + offsetX + col * cellW + (cellW - size) / 2),
        top: Math.round(padY + row * cellH + (cellH - size) / 2),
      });
    }
    return sharp({ create: { width, height, channels: 4, background: config.colors.stripBackground || config.colors.background } })
      .composite(layers).png().toBuffer();
  });
}

const fit = (file, w, h) => memo(`${file}:${w}x${h}`, () =>
  sharp(asset(file)).resize(w, h, { fit: 'contain', background: '#0000' }).png().toBuffer());

/** Archivos de imagen del pase de Apple para un número de sellos. */
export async function applePassImages(filled) {
  const [s1, s2, s3, i1, i2, i3, l1, l2, l3] = await Promise.all([
    stampStrip(filled, 375, 123), stampStrip(filled, 750, 246), stampStrip(filled, 1125, 369),
    fit('icon.png', 29, 29), fit('icon.png', 58, 58), fit('icon.png', 87, 87),
    fit('logo.png', 160, 50), fit('logo.png', 320, 100), fit('logo.png', 480, 150),
  ]);
  return {
    'strip.png': s1, 'strip@2x.png': s2, 'strip@3x.png': s3,
    'icon.png': i1, 'icon@2x.png': i2, 'icon@3x.png': i3,
    'logo.png': l1, 'logo@2x.png': l2, 'logo@3x.png': l3,
  };
}

export const googleHero = (filled) => stampStrip(filled, 1032, 336);
export const googleLogo = () => memo('glogo', () =>
  sharp(asset('icon.png')).resize(660, 660, { fit: 'contain', background: config.colors.background }).flatten({ background: config.colors.background }).png().toBuffer());
