// Regenera las muestras de las líneas gráficas que se ven en Configuración (assets/lineas/*.jpg). Se corre al cambiar un diseño.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createVisual } from '../src/animator/index.js';
import { LINEAS } from '../src/animator/lineas.js';

const RAIZ = path.resolve(import.meta.dirname, '..'), destino = path.join(RAIZ, 'assets/lineas'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lineas-'));
const AZUL = { colors: ['#03070D', '#0B1E46', '#3F79E2', '#6FA8FF', '#EAF2FF'] }, MORADO = { colors: ['#0D0718', '#2A1450', '#7C4DFF', '#9B6DFF', '#F1EBFF'] };
const PALETA = { luz: AZUL, color: MORADO, papel: { bg: '#F5F1EA', colors: ['#F5F1EA', '#1B1B1B', '#7C4DFF', '#B6DF4B', '#E95932'] }, eclipse: MORADO };
fs.mkdirSync(destino, { recursive: true });
for (const linea of Object.keys(LINEAS)) {
  const r = await createVisual({ kind: 'carrusel', formato: '4:5', linea, slides: 1, content: { slides: [{ titulo: 'Tu página tarda, el cliente se va', texto: 'Tres cosas que la hacen lenta y cómo quitarlas hoy.' }] },
    brand: { name: 'Kuper Media', fontHead: 'Inter Tight', fontBody: 'Inter Tight', logoPath: path.join(RAIZ, 'assets/kuper/logo_kuper_blanco.png'), ...PALETA[linea] } }, path.join(tmp, linea));
  fs.copyFileSync(r.cover, path.join(destino, `${linea}.jpg`));
}
