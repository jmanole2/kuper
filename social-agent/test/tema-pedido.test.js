// El tema pedido manda y "Comenta PALABRA" deja de salir en todos los posts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'tema-')), MOCK_LLM: '', SECRET_KEY: 'x', GEMINI_TEXT_API_KEY: 'g', GEMINI_API_KEY: '', ANTHROPIC_API_KEY: '' });
const db = await import('../src/db.js');
const ia = await import('../src/llm/proveedor.js');
const pipe = await import('../src/pipeline.js');
const { elegirReceta, esSaludo, perfilPara, erroresTema } = await import('../src/rotacion.js');
const { captionIssues, pidePalabra, findAsks } = await import('../src/textcheck.js');

const perfil = {
  cliente: 'Kuper', palabra_clave_cta: 'AGENTE', cta_preferido: 'Comenta AGENTE', terminos_busqueda: ['agente de IA para WhatsApp'],
  voz: '# voz\n\n## Quién soy\nVendemos agentes.\n\n## Cómo sueno\nCercano.\n\n## La llamada a la acción\nPalabra AGENTE.\n\n## Fuera de límites\nPolítica.',
  pilares_de_contenido: ['cómo funciona un agente de IA', 'diseño web', 'marca', 'redes', 'anuncios', 'SEO', 'mitos de la IA'].map((nombre) => ({ nombre })),
};
const FMT = ['video_animado', 'carrusel'];

test('"Comenta AGENTE" sale máximo en 1 de cada 4 posts y solo en los de agentes', () => {
  const hist = [];
  for (let i = 0; i < 200; i++) {
    const r = elegirReceta({ perfil, plataforma: 'instagram', historial: hist.slice(0, 12), formatosPermitidos: FMT });
    if (r.accion === 'palabra') assert.match(r.pilar, /agente/); else assert.deepEqual(r.sin_estrella, /agente/.test(r.pilar) ? undefined : ['agente']);
    hist.unshift({ plataforma: 'instagram', pilar: r.pilar, tipo_post: r.tipo_post, estructura: r.estructura, formato: r.formato, accion: r.accion, tema: `t${i}` });
  }
  for (let i = 0; i + 4 <= hist.length; i++) assert.ok(hist.slice(i, i + 4).filter((h) => h.accion === 'palabra').length <= 1);
  assert.ok(hist.some((h) => h.accion === 'palabra'));
  for (let i = 1; i < hist.length; i++) assert.notEqual(hist[i].accion, hist[i - 1].accion);
});

test('marca sin palabra clave: su propia llamada a la acción entra en la rotación', () => {
  const vistas = new Set();
  for (let i = 0; i < 60; i++) vistas.add(elegirReceta({ perfil: { pilares_de_contenido: [{ nombre: 'a' }], cta_preferido: 'Reserva' }, plataforma: 'instagram' }).accion);
  assert.ok(vistas.has('marca') && !vistas.has('palabra'));
});

test('reconoce saludos y avisos, pero no promociones ni consejos', () => {
  for (const t of ['haz de año nuevo', 'Año Nuevo', 'feliz navidad', 'día de las madres', 'aviso: cerramos el 1 de enero']) assert.ok(esSaludo(t), t);
  for (const t of ['promo de año nuevo 2x1', 'propósitos de año nuevo para tu negocio', 'aviso de privacidad en tu web', 'gracias a la IA contestas antes', 'diseño web', '']) assert.ok(!esSaludo(t), t);
});

test('en un saludo la IA no ve ni la palabra clave ni lo que vende la marca', () => {
  const p = perfilPara(perfil, { accion: 'ninguna', especial: true });
  assert.ok(!/AGENTE|Vendemos|WhatsApp/.test(JSON.stringify({ ...p, pilares_de_contenido: [] })));
  assert.match(p.voz, /Cercano/); assert.match(p.voz, /Política/);
});

test('la palabra clave se rechaza cuando no toca, y otra inventada también', () => {
  const con = (copy, accion) => captionIssues(copy, { plataforma: 'instagram', perfil: { palabra_clave_cta: 'AGENTE' }, accion }).join('\n');
  assert.match(con('Comenta AGENTE.\n\nHola', 'guardar'), /quita la palabra clave/);
  assert.match(con('Tu web tarda.\n\nComenta WEB', 'palabra'), /comentar AGENTE/);
  assert.equal(con('Tu web tarda.\n\nGuarda este post para revisarla.', 'guardar'), '');
  assert.equal(con('Tu web tarda.\n\nMídela hoy desde tu celular con datos, no con wifi. ¿Cuántos segundos tarda la tuya en abrir?', 'pregunta'), '');
  assert.ok(!pidePalabra('Nuestro agente comenta tus dudas', 'AGENTE'));
  assert.deepEqual(findAsks('Escríbenos por DM'), ['escribenos']);
});

test('comparación por palabras: año nuevo tiene que verse en pantalla', () => {
  const p = (titular, copy) => ({ tema: 'Año nuevo', animacion: { escenas: [{ titular, apoyo: '' }], cierre: '' }, variantes_copy: [{ copy }] });
  assert.equal(erroresTema(p('Tu agente contesta', 'Comenta AGENTE'), 'haz de año nuevo').length, 1);
  assert.equal(erroresTema(p('Feliz año nuevo', 'Que el nuevo año te trate bien'), 'haz de año nuevo').length, 0);
});

// ---- de punta a punta con una IA falsa que al principio insiste en lo de siempre
db.openDb(':memory:');
const client = db.createClient({ slug: 'k', nombre: 'Kuper', perfil, config: { instagram: { activo: true, frecuencia: 'semanal', modo_publicacion: 'auto', formatos: ['video_animado'] } } });
const post = (fecha, escenas, cierre, copy) => ({
  error: null, cliente: 'Kuper', plataforma: 'instagram', pilar_de_contenido: 'marca', tipo_post: 'historia', estructura: 'dato_curioso', tema: 'Año nuevo', formato_contenido: 'video_animado',
  ganchos: [1, 2, 3].map((id) => ({ formula_id: id, formula: 'x', texto: escenas[0], en_pantalla: escenas[0] })), gancho_elegido: 0, headline_corto: escenas[0], subheadline: '', idea_visual: 'luces',
  trabajo_caption: 'A', variantes_copy: [{ copy, hashtags: [] }], prompt_imagen: null, animacion: { duracion_seg: 12, escenas: escenas.map((titular) => ({ titular, apoyo: '' })), cierre },
  slides: null, requiere_asset_real: false, alt_text: 'x', formato_imagen: '9:16', cta: '', modo_publicacion: 'auto', fecha_sugerida: fecha, inspiracion_competencia: null, advertencias: [],
});
function iaFalsa({ terca }) {
  const pedidos = []; let n = 0;
  ia._reset();
  ia.hooks.fetch = async (_url, opt) => {
    const body = JSON.parse(opt.body), txt = JSON.stringify(body);
    let r;
    if (txt.includes('Revisas si una publicación')) { const malo = /Tu agente contesta/.test(txt); r = { trata_del_tema: !malo, motivo: malo ? 'habla del agente' : '' }; } else {
      pedidos.push(txt); n++;
      const fecha = txt.match(/fecha_calculada[^0-9]+(\d{4}-\d\d-\d\d)/)[1];
      r = n <= terca ? post(fecha, ['Tu agente contesta', 'A toda hora', 'Pruébalo'], 'Comenta AGENTE', 'Comenta AGENTE y te mando la demo.')
        : post(fecha, ['Feliz año nuevo', 'Gracias por este año', 'Nos vemos en el que sigue'], 'Kuper Media', 'Feliz año nuevo. Gracias por acompañarnos estos meses; que el año que empieza te traiga salud, trabajo y tiempo con tu gente.');
    }
    return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(r) }] } }] }), { status: 200 });
  };
  return pedidos;
}

test('pide año nuevo: sale año nuevo, sin palabra clave, aunque la IA insista al principio', async () => {
  const pedidos = iaFalsa({ terca: 1 });
  const { out, errors, accion } = await pipe.probarTexto(client.id, 'instagram', 'haz de año nuevo');
  assert.equal(accion, 'ninguna'); assert.deepEqual(errors, []);
  assert.equal(out.animacion.escenas[0].titular, 'Feliz año nuevo');
  assert.equal(pedidos.length, 2);
  assert.match(pedidos[1], /no trata de lo que pidió el cliente/);
});

test('si la IA nunca lo logra, no se entrega un post de otro tema y el tema queda en la lista', async () => {
  iaFalsa({ terca: 99 });
  await assert.rejects(pipe.generateForPlatform(client.id, 'instagram', { force: true, tema: 'haz de año nuevo' }), /no logró hacer el post/);
  assert.deepEqual(pipe.temasPendientes(db.getClient(client.id)).map((t) => t.texto), ['haz de año nuevo']);
});
