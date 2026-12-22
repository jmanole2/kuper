import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pli-'));
Object.assign(process.env, { DATA_DIR: dir, SECRET_KEY: 'k', MOCK_LLM: '1', TZ: 'UTC', META_APP_ID: 'APP1' });
const db = await import('../src/db.js');
const dif = await import('../src/difusion.js');
db.openDb(':memory:');

const client = db.createClient({ slug: 'pi', nombre: 'Oficinas', perfil: { cliente: 'x', pilares_de_contenido: [{ nombre: 'x' }] },
  config: { plan: { servicios: { chat: true } } }, credentials: { whatsapp: { token: 'T', phone_id: 'PH', waba_id: 'W' } } });

let plantillasMeta = [{ name: 'enero', language: 'es_MX', status: 'APPROVED', category: 'MARKETING', components: [{ type: 'HEADER', format: 'IMAGE' }, { type: 'BODY', text: 'Hola {{1}}, ya llegó enero' }] },
  { name: 'simple', language: 'es_MX', status: 'APPROVED', category: 'UTILITY', components: [{ type: 'BODY', text: 'Hola' }] }];
let consultas = 0, limite = false;
const pedidos = [];
dif.hooks.fetch = async (url, o = {}) => {
  const u = String(url);
  if (u.includes('message_templates') && (o.method || 'GET') === 'GET') {
    consultas++;
    if (limite) return new Response(JSON.stringify({ error: { message: '(#80008) There have been too many calls to this WhatsApp Business account.', code: 80008 } }), { status: 400 });
    return new Response(JSON.stringify({ data: plantillasMeta }));
  }
  pedidos.push({ url: u, metodo: o.method, headers: o.headers || {}, body: o.body && typeof o.body === 'string' ? JSON.parse(o.body) : o.body });
  if (u.includes('/APP1/uploads')) return new Response(JSON.stringify({ id: 'upload:SES1' }));
  if (u.endsWith('/upload:SES1')) return new Response(JSON.stringify({ h: 'HANDLE-123' }));
  if (u.includes('message_templates')) return new Response(JSON.stringify({ id: 'tpl1', status: 'PENDING' }));
  return new Response(JSON.stringify({ messages: [{ id: 'wamid' }] }));
};

test('la lista de plantillas se guarda 10 min, se olvida al crear y sobrevive al error 80008 de Meta', async () => {
  dif.olvidarPlantillas(client);
  consultas = 0;
  await dif.todasPlantillas(client); await dif.todasPlantillas(client); await dif.plantillas(client);
  assert.equal(consultas, 1, 'una sola consulta a Meta');
  limite = true;
  const l = await dif.todasPlantillas(client, { fresca: true });
  assert.equal(l.length, 2, 'con el límite de Meta se usa la última lista');
  dif.olvidarPlantillas(client);
  await assert.rejects(dif.todasPlantillas(client), /límite de consultas, error 80008/);
  limite = false;
});

test('crear una plantilla con imagen: se sube a Meta, va en el encabezado y queda guardada para las campañas', async () => {
  const img = path.join(dir, 'enero.jpg');
  fs.writeFileSync(img, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
  pedidos.length = 0;
  await dif.crearPlantilla(client, { nombre: 'Promo Enero', categoria: 'MARKETING', cuerpo: 'Hola {{1}}, te esperamos en enero.', ejemplos: ['Ana'],
    imagen: { ruta: img, mime: 'image/jpeg', url: 'https://redes.kuper.media/media/enero.jpg' } });
  assert.match(pedidos[0].url, /\/APP1\/uploads\?file_length=7&file_type=image%2Fjpeg$/);
  assert.equal(pedidos[1].headers.file_offset, '0');
  const crear = pedidos.find((p) => p.metodo === 'POST' && p.url.endsWith('/W/message_templates'));
  assert.deepEqual(crear.body.components[0], { type: 'HEADER', format: 'IMAGE', example: { header_handle: ['HANDLE-123'] } });
  assert.equal(dif.imagenPlantilla(client, 'promo_enero'), 'https://redes.kuper.media/media/enero.jpg');
  await assert.rejects(dif.crearPlantilla(client, { nombre: 'x', categoria: 'MARKETING', cuerpo: 'Hola', imagen: { ruta: img, mime: 'image/gif' } }), /JPG o PNG/);
});

test('enviar una plantilla con imagen manda el encabezado; sin imagen avisa qué falta', async () => {
  dif.olvidarPlantillas(client);
  pedidos.length = 0;
  await dif.enviarPlantilla(client, { telefono: '5215511111111', plantilla: 'enero', vals: ['Ana'], imagen: 'https://redes.kuper.media/media/x.jpg' });
  const m = pedidos.at(-1).body;
  assert.deepEqual(m.template.components[0], { type: 'header', parameters: [{ type: 'image', image: { link: 'https://redes.kuper.media/media/x.jpg' } }] });
  assert.equal(m.template.components[1].type, 'body');
  await assert.rejects(dif.enviarPlantilla(client, { telefono: '5215511111111', plantilla: 'enero', vals: ['Ana'] }), /lleva imagen en el encabezado/);
  // la imagen guardada al crear la plantilla se usa sola
  dif.guardarImagenPlantilla(client, 'enero', 'https://redes.kuper.media/media/guardada.jpg');
  await dif.enviarPlantilla(client, { telefono: '5215511111111', plantilla: 'enero', vals: ['Ana'] });
  assert.equal(pedidos.at(-1).body.template.components[0].parameters[0].image.link, 'https://redes.kuper.media/media/guardada.jpg');
  // una plantilla sin imagen no lleva encabezado aunque la campaña traiga una
  await dif.enviarPlantilla(client, { telefono: '5215511111111', plantilla: 'simple', imagen: 'https://redes.kuper.media/media/x.jpg' });
  assert.deepEqual(pedidos.at(-1).body.template.components, []);
});

test('la campaña guarda su imagen y la manda a cada contacto', async () => {
  db.upsertLead(client.id, { nombre: 'Luis', telefono: '5215522222222', origen: 'whatsapp' });
  const c = dif.crear(client, { nombre: 'Enero', plantilla: 'enero', variables: [{ fuente: 'nombre' }], imagen: 'https://redes.kuper.media/media/camp.jpg', filtros: {} }, 'Ana');
  assert.equal(c.imagen, 'https://redes.kuper.media/media/camp.jpg');
  assert.equal(dif.crear(client, { nombre: 'Mala', plantilla: 'enero', imagen: 'javascript:alert(1)', filtros: {} }, 'Ana').imagen, null);
  dif.cambiarEstado(client, c.id, 'aprobar', 'Ana');
  pedidos.length = 0;
  await dif.enviarPendientes(client, { ahora: new Date('2026-12-22T17:00:00Z') });
  const envio = pedidos.find((p) => /5522222222$/.test(p.body?.to || ''));
  assert.equal(envio.body.template.components[0].parameters[0].image.link, 'https://redes.kuper.media/media/camp.jpg');
});
