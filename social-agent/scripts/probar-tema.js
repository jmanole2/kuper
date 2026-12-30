// Escribe el texto de posts sobre los temas que le des, sin guardar, animar ni publicar nada.
//   node scripts/probar-tema.js "año nuevo" "una página web que carga lento"
//   node scripts/probar-tema.js --slug=otra-marca --red=facebook "aniversario"
import * as db from '../src/db.js';
import { probarTexto } from '../src/pipeline.js';

const op = (n, def) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) || def;
const temas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const c = db.listClients().find((x) => x.slug === op('slug', 'kuper-media'));
if (!c) { console.error('No existe esa marca'); process.exit(1); }
for (const tema of temas.length ? temas : ['']) {
  console.log(`\n================ ${tema || '(sin tema: lo elige el sistema)'}`);
  try {
    const { out, errors, accion } = await probarTexto(c.id, op('red', 'instagram'), tema);
    if (out.error) { console.log(`No se generó: ${out.error} ${(out.advertencias || []).join(' ')}`); continue; }
    console.log(`Tema: ${out.tema}\nFormato: ${out.formato_contenido} · Acción asignada: ${accion}\n\nEN PANTALLA`);
    for (const e of out.animacion?.escenas || []) console.log(`  - ${e.titular} | ${e.apoyo}`);
    for (const s of out.slides || []) console.log(`  - ${s.titulo} | ${s.texto}`);
    if (!out.animacion && !out.slides) console.log(`  - ${out.headline_corto} | ${out.subheadline}`);
    if (out.animacion) console.log(`  Cierre: ${out.animacion.cierre}`);
    console.log(`\nTEXTO\n${out.variantes_copy?.[0]?.copy}\n${errors.length ? `\nAvisos:\n- ${errors.join('\n- ')}` : '\nSin avisos.'}`);
  } catch (e) { console.log(`Falló: ${e.message}`); }
}
process.exit(0);
