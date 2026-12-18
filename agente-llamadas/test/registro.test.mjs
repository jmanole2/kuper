import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hooks, camposRegistro, datosRegistro, enviarRegistro } from '../registro.mjs';

const cfg = JSON.parse(readFileSync(new URL('../demos/hitmind-concierge.json', import.meta.url)));
const llamada = (datos, extra = {}) => ({ call_id: 'c9', direction: 'inbound', call_type: 'phone_call', from_number: '+525599998888',
  call_analysis: { call_summary: 'Quiere Super Bowl para clientes.', custom_analysis_data: datos }, ...extra });

test('el análisis pide los campos del registro', () => {
  const c = camposRegistro(cfg);
  assert.deepEqual(c.map((x) => x.name), ['reg_interes', 'reg_para_quien', 'reg_personas', 'reg_fecha_destino', 'reg_requerimientos']);
  assert.deepEqual(camposRegistro({}), []);
});

test('datos: correo limpio, teléfono con lada y campos vacíos fuera', () => {
  const r = datosRegistro(llamada({ nombre_cliente: 'Ana López', correo_cliente: 'Ana @Empresa.mx', telefono_cliente: '55 1111 2222', reg_interes: 'Super Bowl LXI', reg_personas: '10', reg_fecha_destino: 'N/A' }), cfg);
  assert.equal(r.correo, 'ana@empresa.mx');
  assert.equal(r.telefono, '525511112222');
  assert.deepEqual(r.campos, [['Interés', 'Super Bowl LXI'], ['Personas', '10']]);
  assert.equal(datosRegistro(llamada({ nombre_cliente: 'X', correo_cliente: 'no tengo' }), cfg).telefono, '525599998888', 'sin teléfono dicho: el de la línea');
});

test('manda confirmación por correo y aviso al equipo; sin datos no manda nada', async () => {
  const llamadas = [];
  hooks.fetch = async (url, op) => { llamadas.push([url.split('/api/hitmind/')[1], JSON.parse(op.body)]); return { ok: true, status: 200 }; };
  const destino = { slug: 'hitmind', key: 'k' };
  const r = await enviarRegistro({ call: llamada({ nombre_cliente: 'Ana López', correo_cliente: 'ana@empresa.mx', reg_interes: 'Super Bowl LXI' }), cfg, destino, panelUrl: 'https://p' });
  assert.deepEqual(r, { correo: 'enviado', whatsapp: null, aviso: 'enviado' });
  const [conf, aviso] = llamadas;
  assert.equal(conf[0], 'confirmacion');
  assert.equal(conf[1].para, 'ana@empresa.mx');
  assert.match(conf[1].mensaje, /^Hola Ana:/);
  assert.match(conf[1].mensaje, /Better Call HITMIND$/);
  assert.equal(aviso[0], 'avisos');
  assert.equal(aviso[1].correo, true);
  assert.equal(aviso[1].titulo, 'Nuevo registro · Better Call HITMIND');
  assert.match(aviso[1].texto, /Interés: Super Bowl LXI[\s\S]*Correo: ana@empresa\.mx[\s\S]*correo enviado/);
  llamadas.length = 0;
  assert.deepEqual(await enviarRegistro({ call: llamada({ correo_cliente: 'a@b.mx' }), cfg, destino, panelUrl: 'https://p' }), { omitido: 'sin_datos' });
  assert.equal(llamadas.length, 0);
});
