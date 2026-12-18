import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hooks, configHubspot, normalizarTelefono, enVentana, siguienteEnVentana, clasificar, siguienteEstado, variablesSalientes, camposAnalisisHubspot, crearHubspot } from '../hubspot.mjs';

const demo = JSON.parse(readFileSync(new URL('../demos/capitelle-hubspot.json', import.meta.url), 'utf8'));
const cfgH = configHubspot(demo);
const silencio = { log() {}, error() {} };
// Martes 15 dic 2026, 12:00 en CDMX (UTC-6)
const MEDIODIA = Date.parse('2026-12-15T18:00:00Z');

test('teléfonos de México a formato internacional', () => {
  assert.equal(normalizarTelefono('55 1234 5678'), '+525512345678');
  assert.equal(normalizarTelefono('+52 1 55 1234 5678'), '+525512345678');
  assert.equal(normalizarTelefono('(52) 55-1234-5678'), '+525512345678');
  assert.equal(normalizarTelefono('0052 5512345678'), '+525512345678');
  assert.equal(normalizarTelefono('+1 (415) 555-0100'), '+14155550100');
  assert.equal(normalizarTelefono('12345'), null);
  assert.equal(normalizarTelefono(''), null);
});

test('ventana de llamadas en hora de CDMX', () => {
  const r = cfgH.reglas;
  assert.equal(enVentana(MEDIODIA, r), true);
  assert.equal(enVentana(Date.parse('2026-12-15T15:00:00Z'), r), false); // 9:00 CDMX
  assert.equal(enVentana(Date.parse('2026-12-20T18:00:00Z'), r), false); // domingo
  const sig = siguienteEnVentana(Date.parse('2026-12-16T02:00:00Z'), r); // 20:00 martes
  assert.equal(new Date(sig).toISOString(), '2026-12-16T16:00:00.000Z'); // miércoles 10:00
});

test('clasifica llamadas', () => {
  const habló = [{ role: 'agent', content: 'Hola' }, { role: 'user', content: 'Sí, soy yo' }];
  assert.equal(clasificar({ call_status: 'ended', disconnection_reason: 'dial_no_answer', transcript_object: [] }), 'no_contesto');
  assert.equal(clasificar({ call_status: 'ended', disconnection_reason: 'voicemail_reached', transcript_object: habló }), 'buzon');
  assert.equal(clasificar({ call_status: 'ended', disconnection_reason: 'user_hangup', transcript_object: habló, call_analysis: { custom_analysis_data: { pidio_no_llamar: true, resultado: 'interesado' } } }), 'no_llamar');
  assert.equal(clasificar({ call_status: 'ended', disconnection_reason: 'user_hangup', transcript_object: habló, call_analysis: { custom_analysis_data: { resultado: 'interesado' } } }), 'interesado');
  assert.equal(clasificar({ call_status: 'ended', disconnection_reason: 'user_hangup', transcript_object: habló, call_analysis: { custom_analysis_data: { resultado: 'otra cosa' } } }), 'revisar');
});

test('reintentos y fin', () => {
  const a = siguienteEstado({ resultado: 'no_contesto', intentos: 1, ahora: MEDIODIA, cfgH });
  assert.equal(a.kuper_estado_llamada, 'reintentar');
  assert.equal(Number(a.kuper_proximo_intento), MEDIODIA + 3 * 3600e3);
  assert.equal(siguienteEstado({ resultado: 'no_contesto', intentos: 3, ahora: MEDIODIA, cfgH }).kuper_estado_llamada, 'sin_contacto');
  assert.deepEqual(siguienteEstado({ resultado: 'no_llamar', intentos: 1, ahora: MEDIODIA, cfgH }), { kuper_estado_llamada: 'no_llamar', kuper_no_llamar: 'true', kuper_proximo_intento: '' });
  assert.equal(siguienteEstado({ resultado: 'interesado', intentos: 1, ahora: MEDIODIA, cfgH }).kuper_estado_llamada, 'terminado');
  assert.equal(siguienteEstado({ resultado: 'volver_a_llamar', intentos: 1, ahora: MEDIODIA, cfgH }).kuper_estado_llamada, 'reintentar');
});

test('variables de la llamada saliente y campos de análisis', () => {
  const v = variablesSalientes({ properties: { firstname: 'Ana Sofía', lastname: 'Pérez', recent_conversion_event_name: 'Diagnóstico Capitelle', kuper_intentos: '1', kuper_resultado_llamada: 'no_contesto' } }, cfgH);
  assert.match(v.saludo, /hablo con Ana\?/);
  assert.equal(v.nombre_cliente, 'Ana Sofía Pérez');
  assert.match(v.perfil_lead, /Último formulario que llenó: Diagnóstico Capitelle/);
  assert.match(v.perfil_lead, /Llamadas anteriores del agente: 1 \(último resultado: No contestó\)/);
  const campos = camposAnalisisHubspot(demo).map((c) => c.name);
  assert.ok(campos.includes('resultado') && campos.includes('etapa_financiera') && campos.includes('pidio_no_llamar'));
  assert.deepEqual(camposAnalisisHubspot({}), []);
});

// HubSpot y Retell de mentira
function simulado({ contactos = {}, llamadas = [], fallarRetell = false } = {}) {
  const pedidos = [];
  hooks.dormir = async () => {};
  hooks.fetch = async (url, op = {}) => {
    const cuerpo = op.body ? JSON.parse(op.body) : null;
    pedidos.push({ url: String(url), metodo: op.method || 'GET', cuerpo });
    const ok = (d, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(d) });
    const u = new URL(url);
    if (u.hostname === 'api.retellai.com') {
      if (u.pathname === '/v2/create-phone-call') return fallarRetell ? ok({ error: 'x' }, 500) : ok({ call_id: 'call_1' });
      if (u.pathname === '/v3/list-calls') return ok({ items: llamadas });
      const g = /^\/v2\/get-call\/(.+)$/.exec(u.pathname);
      if (g) return ok(llamadas.find((c) => c.call_id === g[1]));
    }
    if (u.pathname === '/crm/v3/objects/contacts/search') {
      const f = cuerpo.filterGroups[0].filters;
      const estado = f.find((x) => x.propertyName === 'kuper_estado_llamada');
      const res = Object.values(contactos).filter((c) => (estado?.operator === 'NOT_HAS_PROPERTY' ? !c.properties.kuper_estado_llamada : estado?.operator === 'EQ' ? c.properties.kuper_estado_llamada === estado.value : true)
        && (!f.some((x) => /searchable/.test(x.propertyName)) || c.properties.phone?.replace(/\D/g, '').endsWith(f[0].value)));
      return ok({ total: res.length, results: res });
    }
    const c = /^\/crm\/v3\/objects\/contacts\/(\w+)$/.exec(u.pathname);
    if (c && op.method === 'PATCH') { Object.assign(contactos[c[1]].properties, cuerpo.properties); return ok(contactos[c[1]]); }
    if (c && op.method === 'DELETE') { delete contactos[c[1]]; return ok(null, 204); }
    if (c) return contactos[c[1]] ? ok(contactos[c[1]]) : ok({ message: 'no' }, 404);
    if (u.pathname === '/crm/v3/objects/contacts' && op.method === 'POST') { const id = String(900 + Object.keys(contactos).length); contactos[id] = { id, properties: { ...cuerpo.properties } }; return ok(contactos[id], 201); }
    if (u.pathname === '/crm/v3/objects/notes') return ok({ id: 'nota_1' }, 201);
    if (u.pathname === '/crm/v3/objects/tasks') return ok({ id: 'tarea_1' }, 201);
    return ok({ message: 'ruta desconocida' }, 404);
  };
  return pedidos;
}
const nuevoModulo = (extra = {}) => crearHubspot({ demo: { ...demo, hubspot: { ...demo.hubspot, marcar: true, ...extra } }, clave: 'capitelle-hubspot', token: 'pat-xxx', retellKey: 'key',
  agenteId: async () => 'agent_1', desde: '+525500000000', archivo: join(mkdtempSync(join(tmpdir(), 'hs-')), 'e.json'), log: silencio });

test('el marcador llama a un lead nuevo y lo marca antes en HubSpot', async () => {
  const contactos = { 101: { id: '101', properties: { firstname: 'Ana', phone: '55 1234 5678', createdate: String(MEDIODIA - 3600e3) } } };
  const pedidos = simulado({ contactos });
  const m = nuevoModulo();
  const r = await m.turno(MEDIODIA);
  assert.deepEqual(r, { llamadas: ['call_1'] });
  const i = pedidos.findIndex((p) => p.metodo === 'PATCH');
  const j = pedidos.findIndex((p) => p.url.endsWith('/v2/create-phone-call'));
  assert.ok(i >= 0 && i < j, 'se marca en HubSpot antes de llamar');
  assert.equal(pedidos[i].cuerpo.properties.kuper_estado_llamada, 'llamando');
  const llamada = pedidos[j].cuerpo;
  assert.equal(llamada.to_number, '+525512345678');
  assert.equal(llamada.metadata.hubspot_id, '101');
  assert.match(llamada.retell_llm_dynamic_variables.saludo, /Ana/);
  assert.equal(contactos[101].properties.kuper_ultima_llamada_id, 'call_1');
  // En la siguiente vuelta no le vuelve a llamar (está "llamando" y solo hay 1 simultánea).
  assert.deepEqual(await m.turno(MEDIODIA + 60e3), { motivo: 'en_llamada' });
});

test('fuera de horario, apagado o modo prueba no llama', async () => {
  const contactos = { 101: { id: '101', properties: { firstname: 'Ana', phone: '5512345678', createdate: String(MEDIODIA - 3600e3) } } };
  simulado({ contactos });
  assert.deepEqual(await nuevoModulo().turno(Date.parse('2026-12-16T03:00:00Z')), { motivo: 'fuera_de_horario' });
  assert.deepEqual(await nuevoModulo({ marcar: false }).turno(MEDIODIA), { motivo: 'apagado' });
  const prueba = crearHubspot({ demo: { ...demo, hubspot: { ...demo.hubspot, marcar: true } }, clave: 'x', token: 't', retellKey: 'k', agenteId: async () => 'a', desde: '+525500000000',
    prueba: '+52 33 1111 2222', archivo: join(mkdtempSync(join(tmpdir(), 'hs-')), 'e.json'), log: silencio });
  assert.deepEqual(await prueba.turno(MEDIODIA), { llamadas: [] });
  assert.equal(contactos[101].properties.kuper_estado_llamada, undefined);
});

test('si Retell falla, el lead queda para reintentar', async () => {
  const contactos = { 101: { id: '101', properties: { phone: '5512345678', createdate: String(MEDIODIA - 3600e3) } } };
  simulado({ contactos, fallarRetell: true });
  await nuevoModulo().turno(MEDIODIA);
  assert.equal(contactos[101].properties.kuper_estado_llamada, 'reintentar');
  assert.equal(contactos[101].properties.kuper_intentos, '1');
});

test('después de la llamada: nota, propiedades y tarea, una sola vez', async () => {
  const contactos = { 101: { id: '101', properties: { firstname: 'Ana', phone: '5512345678', kuper_estado_llamada: 'llamando', kuper_intentos: '1', hubspot_owner_id: '77' } } };
  const llamada = { call_id: 'call_1', call_status: 'ended', direction: 'outbound', disconnection_reason: 'agent_hangup', start_timestamp: MEDIODIA - 600e3, end_timestamp: MEDIODIA - 300e3,
    metadata: { origen: 'hubspot', hubspot_id: '101', intento: '1' },
    transcript_object: [{ role: 'agent', content: 'Hola Ana' }, { role: 'user', content: 'Hola <b>sí</b>' }],
    call_analysis: { call_summary: 'Quiere empezar a invertir.', custom_analysis_data: { resultado: 'interesado', nivel_interes: 'alto', etapa_financiera: 'empieza desde cero', correo_cliente: 'ana@ejemplo.com' } } };
  const pedidos = simulado({ contactos, llamadas: [llamada] });
  const m = nuevoModulo();
  assert.deepEqual(await m.sincronizar(MEDIODIA), { procesadas: 1 });
  const nota = pedidos.find((p) => p.url.endsWith('/notes')).cuerpo;
  assert.match(nota.properties.hs_note_body, /Interesada/);
  assert.match(nota.properties.hs_note_body, /&lt;b&gt;sí/); // sin HTML del lead
  assert.equal(nota.associations[0].to.id, '101');
  const p = contactos[101].properties;
  assert.equal(p.kuper_estado_llamada, 'terminado');
  assert.equal(p.kuper_resultado_llamada, 'interesado');
  assert.equal(p.kuper_nivel_interes, 'alto');
  assert.equal(p.email, 'ana@ejemplo.com');
  const tarea = pedidos.find((p) => p.url.endsWith('/tasks')).cuerpo;
  assert.equal(tarea.properties.hubspot_owner_id, '77');
  assert.equal(tarea.properties.hs_task_priority, 'HIGH');
  // Otra vuelta: no repite nada.
  const antes = pedidos.length;
  await m.sincronizar(MEDIODIA + 60e3);
  assert.equal(pedidos.slice(antes).filter((x) => /notes|tasks/.test(x.url)).length, 0);
});

test('llamada entrante de alguien nuevo: crea el contacto', async () => {
  const contactos = {};
  const llamada = { call_id: 'call_9', call_status: 'ended', direction: 'inbound', call_type: 'phone_call', from_number: '+525598765432', disconnection_reason: 'user_hangup',
    transcript_object: [{ role: 'user', content: 'Hola, quiero información' }],
    call_analysis: { call_summary: 'Pidió información.', custom_analysis_data: { resultado: 'interesado', nombre_cliente: 'Laura Gómez' } } };
  simulado({ contactos, llamadas: [llamada] });
  await nuevoModulo().sincronizar(MEDIODIA);
  const [c] = Object.values(contactos);
  assert.equal(c.properties.phone, '+525598765432');
  assert.equal(c.properties.firstname, 'Laura');
  assert.equal(c.properties.kuper_resultado_llamada, 'interesado');
});

test('nunca llama a clientas (excluir)', async () => {
  const contactos = { 101: { id: '101', properties: { firstname: 'Ana', phone: '5512345678', lifecyclestage: 'customer', createdate: String(MEDIODIA - 3600e3) } } };
  simulado({ contactos });
  assert.deepEqual(await nuevoModulo().turno(MEDIODIA), { motivo: 'sin_leads' });
});

test('Capitelle: Ana Sofi, de tú, sin aviso de grabación y con el motivo del seguimiento', () => {
  const v = variablesSalientes({ properties: { firstname: 'Laura' } }, cfgH);
  assert.equal(v.saludo, 'Hola, ¿hablo con Laura? Soy Ana Sofi, asistente virtual de Capitelle Finance.');
  assert.doesNotMatch(v.saludo, /grabada/);
  assert.match(v.motivo_llamada, /objetivos financieros para el próximo año/);
  assert.ok(camposAnalisisHubspot(demo).some((c) => c.name === 'objetivos_proximo_anio'));
  assert.ok(camposAnalisisHubspot(demo).find((c) => c.name === 'resultado').choices.includes('basura'));
});

const llamadaBasura = (id) => ({ call_id: id, call_status: 'ended', direction: 'outbound', disconnection_reason: 'agent_hangup', start_timestamp: MEDIODIA - 600e3,
  metadata: { origen: 'hubspot', hubspot_id: '201', intento: '1' }, transcript_object: [{ role: 'user', content: 'Yo nunca me registré, esto es una broma' }],
  call_analysis: { call_summary: 'Dice que nunca se registró.', custom_analysis_data: { resultado: 'basura', nivel_interes: 'bajo' } } });

test('lead basura: se etiqueta, pasa a no calificado y no crea tarea', async () => {
  const contactos = { 201: { id: '201', properties: { firstname: 'X', phone: '5511112222', kuper_estado_llamada: 'llamando', kuper_intentos: '1' } } };
  const pedidos = simulado({ contactos, llamadas: [llamadaBasura('call_b1')] });
  await nuevoModulo().sincronizar(MEDIODIA);
  const p = contactos[201].properties;
  assert.equal(p.kuper_resultado_llamada, 'basura');
  assert.equal(p.kuper_lead_basura, 'true');
  assert.equal(p.kuper_estado_llamada, 'terminado');
  assert.equal(p.hs_lead_status, 'UNQUALIFIED');
  assert.ok(pedidos.some((x) => x.url.endsWith('/notes')), 'deja la nota');
  assert.ok(!pedidos.some((x) => x.url.endsWith('/tasks')), 'sin tarea para la asesora');
  assert.ok(!pedidos.some((x) => x.metodo === 'DELETE'), 'por defecto no borra');
});

test('lead basura con "borrar": se archiva el contacto', async () => {
  const contactos = { 201: { id: '201', properties: { phone: '5511112222', kuper_estado_llamada: 'llamando', kuper_intentos: '1' } } };
  const pedidos = simulado({ contactos, llamadas: [llamadaBasura('call_b2')] });
  await nuevoModulo({ basura: { accion: 'borrar' } }).sincronizar(MEDIODIA);
  assert.ok(pedidos.some((x) => x.metodo === 'DELETE' && x.url.endsWith('/crm/v3/objects/contacts/201')));
  assert.equal(contactos[201], undefined);
});

test('lo que averigua la asistente va a sus propias propiedades (columnas en HubSpot)', async () => {
  const contactos = { 101: { id: '101', properties: { firstname: 'Ana', phone: '5512345678', kuper_estado_llamada: 'llamando', kuper_intentos: '1' } } };
  const llamada = { call_id: 'call_o', call_status: 'ended', direction: 'outbound', disconnection_reason: 'agent_hangup', start_timestamp: MEDIODIA - 600e3,
    metadata: { origen: 'hubspot', hubspot_id: '101', intento: '1' }, transcript_object: [{ role: 'user', content: 'Quiero ahorrar' }],
    call_analysis: { call_summary: 'Quiere ahorrar.', custom_analysis_data: { resultado: 'interesado', objetivos_proximo_anio: 'Juntar un fondo de emergencia', obstaculo: 'Miedo' } } };
  simulado({ contactos, llamadas: [llamada] });
  await nuevoModulo().sincronizar(MEDIODIA);
  assert.equal(contactos[101].properties.kuper_objetivos_proximo_anio, 'Juntar un fondo de emergencia');
  assert.equal(contactos[101].properties.kuper_obstaculo, 'Miedo');
});
