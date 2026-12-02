// Genera imágenes de ejemplo en assets/ (icon.png, logo.png, stamp.png).
// Reemplázalas por las del cliente: icon y stamp cuadrados con fondo transparente (≥ 600 px), logo horizontal (≥ 480×150).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT, config } from '../src/config.js';

const dir = path.join(ROOT, 'assets');
const fg = config.colors.foreground;
const force = process.argv.includes('--force');
const out = async (name, svg) => {
  const file = path.join(dir, name);
  if (fs.existsSync(file) && !force) return console.log(`existe, no se toca: assets/${name}`);
  await sharp(Buffer.from(svg)).png().toFile(file);
  console.log(`generado: assets/${name}`);
};

const cup = `
  <path d="M170 250 h260 v150 a110 110 0 0 1 -110 110 h-40 a110 110 0 0 1 -110 -110 z" fill="${fg}"/>
  <path d="M430 290 h30 a55 55 0 0 1 0 110 h-34" fill="none" stroke="${fg}" stroke-width="28"/>
  <path d="M240 210 c-25 -35 25 -55 0 -95 M300 210 c-25 -35 25 -55 0 -95 M360 210 c-25 -35 25 -55 0 -95" fill="none" stroke="${fg}" stroke-width="18" stroke-linecap="round"/>`;

await out('stamp.png', `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
  <circle cx="300" cy="300" r="280" fill="none" stroke="${fg}" stroke-width="22"/>${cup}</svg>`);
await out('icon.png', `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
  <rect width="600" height="600" rx="120" fill="${config.colors.background}"/>${cup}</svg>`);
await out('logo.png', `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="300" viewBox="0 0 960 300">
  <text x="0" y="215" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" font-size="170" fill="${fg}">${config.business.name.toUpperCase()}</text></svg>`);
