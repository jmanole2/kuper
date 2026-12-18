// node --test agente-llamadas/test/agenda-panel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearAgendaPanel, herramientasAgenda, hooks } from '../agenda-panel.mjs';
import { construirPrompt } from '../prompt.mjs';
import { readFileSync } from 'node:fs';

const demo = { panel_slug: 'capitelle', zona_horaria: 'America/Mexico_City', agenda_panel: true };
const ahora = Date.parse('2026-12-15T18:00:00Z'); // martes 12:00 CDMX
hooks.ahora = () => ahora;
const silencio = { error() {} };
function panel(respuestas) {
  const pedidos = [];
  hooks.fetch = async (url, op = {}) => {
    pedidos.push({ url, op, cuerpo: op.body ? JSON.parse(op.body) : null });
    const r = respuestas(url, op);
    return { ok: r.status < 400, status: r.status, json: async () => r.datos };
  };
  return pedidos;
}
const agenda = crearAgendaPanel({ panelUrl: 'https://redes.kuper.media/', llaveDe: (s) => (s === 'capitelle' ? 'llave' : ''), log: silencio });
const slot = (iso) => ({ inicio: iso, fin: iso });

test('ver horarios: pocos por día, con el valor exacto para agendar', async () => {
  const horarios = ['2026-12-15T17:00:00.000Z', '2026-12-15T20:00:00.000Z', '2026-12-16T16:00:00.000Z', '2026-12-16T17:00:00.000Z', '2026-12-16T18:00:00.000Z', '2026-12-16T19:00:00.000Z', '2026-12-16T20:00:00.000Z', '2026-12-17T16:00:00.000Z', '2026-12-18T16:00:00.000Z'].map(slot);
  const pedidos = panel(() => ({ status: 200, datos: { horarios } }));
  const r = await agenda.ver(demo, {});
  assert.equal(pedidos[0].url, 'https://redes.kuper.media/api/capitelle/disponibilidad?dias=7');
  assert.equal(pedidos[0].op.headers.Authorization, 'Bearer llave');
  assert.doesNotMatch(r, /2026-12-15T17:00/, 'no ofrece horarios que ya pasaron');
  assert.match(r, /martes, 15 de diciembre, 2:00 p\.m\. \(2026-12-15T20:00:00.000Z\)/);
  assert.doesNotMatch(r, /2026-12-16T20:00/, 'máximo 4 por día');
  assert.doesNotMatch(r, /2026-12-18/, 'máximo 3 días');
});

test('agendar: manda la cita al panel con el teléfono de la llamada; si se ocupó, da alternativas', async () => {
  let pedidos = panel(() => ({ status: 200, datos: { ok: true } }));
  const r = await agenda.agendar(demo, { fecha_hora: '2026-12-16T17:00:00.000Z', nombre: 'Laura Gómez', correo: 'Laura@x.mx', tema: 'Empezar a invertir' }, { direction: 'outbound', to_number: '+525511112222' });
  assert.match(r, /^Listo: quedó agendada para el miércoles, 16 de diciembre, 11:00 a\.m\.; confírmale/);
  const c = pedidos[0].cuerpo;
  assert.equal(pedidos[0].url, 'https://redes.kuper.media/api/capitelle/citas');
  assert.deepEqual([c.inicio, c.nombre, c.telefono, c.origen], ['2026-12-16T17:00:00.000Z', 'Laura Gómez', '+525511112222', 'llamada']);
  assert.match(c.motivo, /Empezar a invertir · Correo: laura@x\.mx/);
  pedidos = panel(() => ({ status: 409, datos: { error: 'ocupado', alternativas: [slot('2026-12-16T18:00:00.000Z')] } }));
  assert.match(await agenda.agendar(demo, { fecha_hora: '2026-12-16T17:00:00.000Z', nombre: 'Laura' }), /ya se ocupó.*2026-12-16T18:00:00.000Z/);
  assert.match(await agenda.agendar(demo, { fecha_hora: '2026-12-01T17:00:00.000Z', nombre: 'Laura' }), /no es válido/);
  assert.match(await agenda.agendar(demo, { fecha_hora: '2026-12-16T17:00:00.000Z' }), /Falta el nombre/);
});

test('sin llave del panel o si el panel falla, no inventa horarios', async () => {
  panel(() => ({ status: 500, datos: { error: 'x' } }));
  assert.match(await agenda.ver(demo), /No inventes horarios/);
  assert.match(await agenda.ver({ ...demo, panel_slug: 'otra' }), /No inventes horarios/);
});

test('herramientas y prompt de Capitelle', () => {
  const t = herramientasAgenda({ base: 'https://llamadas.kuper.media', token: 'tok', demo: 'capitelle-hubspot' });
  assert.deepEqual(t.map((x) => x.name), ['ver_horarios_calendario', 'agendar_llamada']);
  assert.equal(t[1].url, 'https://llamadas.kuper.media/funciones/agenda?demo=capitelle-hubspot&accion=agendar');
  const cfg = JSON.parse(readFileSync(new URL('../demos/capitelle-hubspot.json', import.meta.url), 'utf8'));
  const p = construirPrompt(cfg, {});
  assert.match(p, /Eres Ana Sofi, asistente virtual de Capitelle/);
  assert.match(p, /## Agendar una llamada con una asesora de Capitelle/);
  assert.match(p, /ver_horarios_calendario/);
  assert.match(p, /Nunca digas ni des a entender que es un banco, una casa de bolsa/);
  assert.match(p, /Nunca des una recomendación de inversión/);
  assert.doesNotMatch(p, /consultar_disponibilidad/, 'sin la función de oficinas de Inhouse');
  assert.doesNotMatch(p, /Al saludar ya se avisó que la llamada puede ser grabada/);
});
