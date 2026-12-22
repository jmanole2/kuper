// node --test agente-llamadas/test/entrante.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { numeroTransferencia, respuestaEntrante, variableTransferencia } from '../entrante.mjs';

const demo = { negocio: 'Inhouse Work', asistente: 'Valeria', panel_slug: 'inhouse-work' };

test('el número del equipo sale de la demo o del .env, nunca del repo', () => {
  assert.equal(variableTransferencia('inhousework'), 'TRANSFERIR_INHOUSEWORK');
  assert.equal(numeroTransferencia(demo, 'inhousework', {}), '');
  assert.equal(numeroTransferencia(demo, 'inhousework', { TRANSFERIR_INHOUSEWORK: ' +525511112222 ' }), '+525511112222');
  assert.equal(numeroTransferencia({ ...demo, numero_transferencia: '+525533334444' }, 'inhousework', { TRANSFERIR_INHOUSEWORK: '+52551' }), '+525533334444');
});

test('en pausa u horario del equipo la asistente saluda y transfiere', () => {
  const r = respuestaEntrante({ demo, clave: 'inhousework', turno: { atiende: 'equipo', motivo: 'pausa' }, infoPanel: 'Precios nuevos', transferencia: '+525511112222' });
  assert.equal(r.call_inbound.dynamic_variables.modo_llamada, 'transferir');
  assert.match(r.call_inbound.dynamic_variables.saludo, /Inhouse Work.*asesor/);
  assert.equal(r.call_inbound.dynamic_variables.info_panel, 'Precios nuevos');
  assert.deepEqual(r.call_inbound.metadata, { origen: 'telefono-inhousework', atiende: 'equipo', motivo: 'pausa' });
});

test('contesta la asistente si le toca, si no hay número del equipo o si el panel no responde', () => {
  const ia = respuestaEntrante({ demo, clave: 'inhousework', turno: { atiende: 'ia', motivo: 'fuera_de_horario' }, transferencia: '+525511112222' });
  assert.equal(ia.call_inbound.dynamic_variables.modo_llamada, 'atender');
  assert.equal(ia.call_inbound.dynamic_variables.saludo, undefined); // usa el saludo normal
  const sinNumero = respuestaEntrante({ demo, clave: 'inhousework', turno: { atiende: 'equipo', motivo: 'pausa' }, transferencia: '' });
  assert.equal(sinNumero.call_inbound.dynamic_variables.modo_llamada, 'atender');
  const sinPanel = respuestaEntrante({ demo, clave: 'inhousework', turno: null, transferencia: '+525511112222' });
  assert.deepEqual(sinPanel.call_inbound.metadata, { origen: 'telefono-inhousework', atiende: 'ia', motivo: 'sin_panel' });
});

test('aviso de grabación en el saludo si la demo lo pide', async () => {
  const { avisoGrabacion, AVISO_GRABACION } = await import('../entrante.mjs');
  assert.equal(avisoGrabacion({}), '');
  assert.equal(avisoGrabacion({ aviso_grabacion: true }), AVISO_GRABACION);
  assert.equal(avisoGrabacion({ aviso_grabacion: ' Se graba para darte un mejor servicio. ' }), 'Se graba para darte un mejor servicio.');
  const r = respuestaEntrante({ demo: { negocio: 'Inhouse Work', aviso_grabacion: true }, clave: 'inhousework', turno: { atiende: 'equipo' }, transferencia: '+525500000000' });
  assert.equal(r.call_inbound.dynamic_variables.saludo, `Hola, gracias por llamar a Inhouse Work. ${AVISO_GRABACION} En un momento le comunico con un asesor.`);
  const sin = respuestaEntrante({ demo: { negocio: 'X' }, clave: 'x', turno: { atiende: 'equipo' }, transferencia: '+52' });
  assert.doesNotMatch(sin.call_inbound.dynamic_variables.saludo, /grabada/);
});

test('Inhouse no dice "asesor": saludo e instrucciones usan "encargado"', async () => {
  const { construirPrompt } = await import('../prompt.mjs');
  const demo = JSON.parse((await import('node:fs')).readFileSync(new URL('../demos/inhousework.json', import.meta.url), 'utf8'));
  const r = respuestaEntrante({ demo, clave: 'inhousework', turno: { atiende: 'equipo' }, transferencia: '+525500000000' });
  assert.match(r.call_inbound.dynamic_variables.saludo, /con el encargado del área\.$/);
  assert.doesNotMatch(construirPrompt(demo, { transferir: '1' }).replace('nunca asesor', ''), /asesor(a|es)?(?!\p{L})/iu);
});
