// PDF sin dependencias: texto (Helvetica y Times), líneas, rectángulos y un JPEG. Medidas en puntos, tamaño carta, "y" desde arriba.
import { readFileSync } from 'node:fs';

const ANCHOS = JSON.parse(readFileSync(new URL('./fuentes-pdf.json', import.meta.url), 'utf8'));
const FUENTES = { n: 'Helvetica', b: 'Helvetica-Bold', t: 'Times-Bold', i: 'Times-Italic' };
const W1252 = { '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 };
const bytes = (s) => [...String(s ?? '').normalize('NFC')].map((c) => W1252[c] ?? (c.codePointAt(0) < 32 ? 32 : c.codePointAt(0) < 256 ? c.codePointAt(0) : 0)).filter(Boolean); // sin emojis
const n2 = (x) => Number(x.toFixed(2));
const rgb = (h) => [1, 3, 5].map((i) => n2(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
export const ANCHO = 612, ALTO = 792;

export function crearPdf({ titulo = '' } = {}) {
  const paginas = []; let ops = null, img = null;
  const api = {
    pagina() { ops = []; paginas.push(ops); return api; },
    ancho: (s, f, t) => bytes(s).reduce((a, b) => a + (ANCHOS[f][b - 32] || 0), 0) * t / 1000,
    texto(s, x, y, { f = 'n', t = 10, color = '#222222', al = 'izq' } = {}) {
      const w = al === 'izq' ? 0 : api.ancho(s, f, t), x0 = x - (al === 'der' ? w : al === 'cen' ? w / 2 : 0);
      ops.push(`BT /${f} ${t} Tf ${rgb(color)} rg ${n2(x0)} ${n2(ALTO - y)} Td <${Buffer.from(bytes(s)).toString('hex')}> Tj ET`);
      return api;
    },
    /** Parte el texto en renglones que caben en `ancho`. */
    renglones(s, ancho, f = 'n', t = 10) {
      const out = ['']; 
      for (const p of String(s).split(/\s+/)) { const l = out.at(-1), j = l ? `${l} ${p}` : p; if (l && api.ancho(j, f, t) > ancho) out.push(p); else out[out.length - 1] = j; }
      return out;
    },
    /** Párrafo; devuelve la "y" siguiente. */
    parrafo(s, x, y, ancho, { f = 'n', t = 10, alto = t * 1.35, ...o } = {}) { for (const l of api.renglones(s, ancho, f, t)) { api.texto(l, x, y, { f, t, ...o }); y += alto; } return y; },
    caja(x, y, w, h, { relleno, borde, g = 0.8 } = {}) { ops.push(`${relleno ? `${rgb(relleno)} rg ` : ''}${borde ? `${rgb(borde)} RG ${g} w ` : ''}${n2(x)} ${n2(ALTO - y - h)} ${n2(w)} ${n2(h)} re ${relleno && borde ? 'B' : relleno ? 'f' : 'S'}`); return api; },
    linea(x1, y1, x2, y2, { color = '#cccccc', g = 0.8 } = {}) { ops.push(`${rgb(color)} RG ${g} w ${n2(x1)} ${n2(ALTO - y1)} m ${n2(x2)} ${n2(ALTO - y2)} l S`); return api; },
    imagen(jpg, x, y, w, h) { img = jpg; ops.push(`q ${w} 0 0 ${h} ${n2(x)} ${n2(ALTO - y - h)} cm /Im Do Q`); return api; },
    fin() {
      const obj = [], nuevo = (c) => obj.push(Buffer.isBuffer(c) ? c : Buffer.from(c, 'latin1'));
      const flujo = (dic, datos) => Buffer.concat([Buffer.from(`<< ${dic} /Length ${datos.length} >>\nstream\n`, 'latin1'), datos, Buffer.from('\nendstream')]);
      const kF = Object.keys(FUENTES), nImg = img ? 1 : 0, base = 3 + kF.length + nImg; // 1 catálogo, 2 páginas, 3 info, fuentes, imagen, páginas
      nuevo('<< /Type /Catalog /Pages 2 0 R /Lang (es-MX) >>');
      nuevo(`<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${base + 1 + i * 2} 0 R`).join(' ')}] >>`);
      nuevo(`<< /Title <${Buffer.from(`\uFEFF${titulo}`, 'utf16le').swap16().toString('hex')}> /Producer (Kuper) >>`);
      for (const k of kF) nuevo(`<< /Type /Font /Subtype /Type1 /BaseFont /${FUENTES[k]} /Encoding /WinAnsiEncoding >>`);
      if (img) { const { w, h } = medidasJpeg(img); nuevo(flujo(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, img)); }
      const rec = `<< /Font << ${kF.map((k, i) => `/${k} ${4 + i} 0 R`).join(' ')} >>${img ? ` /XObject << /Im ${4 + kF.length} 0 R >>` : ''} >>`;
      paginas.forEach((p, i) => { nuevo(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources ${rec} /Contents ${base + 2 + i * 2} 0 R >>`); nuevo(flujo('', Buffer.from(p.join('\n'), 'latin1'))); });
      const partes = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')], pos = []; let n = partes[0].length;
      const mete = (b) => { partes.push(b); n += b.length; };
      obj.forEach((o, i) => { pos.push(n); mete(Buffer.from(`${i + 1} 0 obj\n`)); mete(o); mete(Buffer.from('\nendobj\n')); });
      const xref = n;
      mete(Buffer.from(`xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
      return Buffer.concat(partes);
    },
  };
  return api;
}
export function medidasJpeg(b) {
  for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }; i += 2 + b.readUInt16BE(i + 2); }
  throw new Error('JPEG no válido');
}
