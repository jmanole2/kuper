// Simula Google Ads, Drive y Sheets. Ejecutar: node --test conquer-ads/prueba.test.cjs
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const codigo = require('node:fs').readFileSync(__dirname + '/conquer-google-ads.js', 'utf8');

class Hoja {
  constructor(n, d = [], max = 40) { this.n = n; this.d = d.map(f => [...f]); this.max = max; }
  getName() { return this.n; } setName(n) { this.n = n; }
  setFrozenRows() {} setColumnWidth() {} setColumnWidths() {} clear() { this.d = []; }
  getLastRow() { let n = this.d.length; while (n && !(this.d[n - 1] || []).some(v => v !== '' && v !== undefined)) n--; return n; }
  getMaxRows() { return this.max; }
  insertRowsAfter(_, n) { this.max += n; }
  getRange(r, c, n = 1, m = 1) {
    assert.ok(r >= 1 && n >= 1 && m >= 1 && r + n - 1 <= this.max && c + m - 1 <= 26, 'rango fuera de la hoja');
    const h = this;
    const poner = f => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) (h.d[r - 1 + i] ??= [])[c - 1 + j] = f(i, j); };
    const o = {
      getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => h.d[r - 1 + i]?.[c - 1 + j] ?? '')),
      setValues(v) { assert.equal(v.length, n); v.forEach(f => assert.equal(f.length, m)); poner((i, j) => { assert.notEqual(v[i][j], undefined); return v[i][j]; }); return o; },
      clearContent() { poner(() => ''); return o; },
    };
    for (const k of ['setNumberFormat', 'setBackground', 'setFontColor', 'setFontWeight', 'setFontSize', 'setWrap']) o[k] = () => o;
    return o;
  }
}
class Libro {
  constructor(nombre, hojas = [new Hoja('Hoja 1')]) { this.nombre = nombre; this.hojas = hojas; this.copias = []; }
  getSheets() { return this.hojas; }
  getSheetByName(n) { return this.hojas.find(h => h.n === n) || null; }
  insertSheet(n, i) { assert.ok(!this.getSheetByName(n)); assert.ok(n.length <= 31); const h = new Hoja(n); this.hojas.splice(i, 0, h); return h; }
  setSpreadsheetTimeZone() {} setSpreadsheetLocale() {}
  getUrl() { return 'url:' + this.nombre; } getId() { return this.nombre; } addViewers(v) { this.lectores = v; }
  copy(n) { const c = new Libro(n, this.hojas.map(h => new Hoja(h.n, h.d, h.max))); this.copias.push(c); return c; }
}
const cuenta = (n, id) => ({ getName: () => n, getCustomerId: () => id, getCurrencyCode: () => 'MXN' });
const CUENTAS = [cuenta('Plazas Conquer', '111-111-1111'), cuenta('Otro cliente', '333-333-3333')];

function correr(drive, fecha, { config = {}, mcc = false, falla = '', clics = 5 } = {}) {
  let actual = mcc ? null : CUENTAS[0];
  const correos = [], consultas = [];
  const iter = a => ({ i: 0, hasNext() { return this.i < a.length; }, next() { return a[this.i++]; } });
  const ctx = {
    Logger: { log() {} }, MailApp: { sendEmail: (...a) => correos.push(a) },
    DriveApp: { getFilesByName: n => iter(drive.filter(l => l.nombre === n).map(l => ({ isTrashed: () => !!l.basura, getId: () => l }))) },
    SpreadsheetApp: { openById: l => l, flush() {}, create: n => { const l = new Libro(n); drive.push(l); return l; } },
    Utilities: { formatDate: (_, z, f) => f.includes('HH') ? fecha + ' 10:00' : fecha },
    AdsApp: { currentAccount: () => actual, search(q) {
      if (falla && q.includes("'" + falla)) throw new Error('sin permiso');
      consultas.push(actual.getName() + ' ' + q);
      const fila = name => ({ campaign: { id: '9', name, advertisingChannelType: 'SEARCH', status: 'ENABLED' },
        metrics: { impressions: '100', clicks: clics, costMicros: '10000000', conversions: 2, conversionsValue: 0 },
        adGroup: { name: 'g' }, adGroupCriterion: { keyword: { text: 'local', matchType: 'EXACT' } }, searchTermView: { searchTerm: '10-12' } });
      return iter([fila('Búsqueda MÉRIDA'), fila('PMax Mérida'), fila('Genérica')]);
    } },
  };
  if (mcc) ctx.AdsManagerApp = { accounts: () => ({ get: () => iter(CUENTAS) }), select: c => { actual = c; } };
  vm.createContext(ctx);
  vm.runInContext(codigo + '\nObject.assign(CONFIG, ' + JSON.stringify({ HISTORIAL_DESDE: '2026-01', SOLO_MESES_CERRADOS: false, DIA_CORTE: 5, ...config }) + ');', ctx);
  let error; try { vm.runInContext('main()', ctx); } catch (e) { error = e; }
  return { correos, consultas, error };
}
const filas = (ss, h) => ss.getSheetByName(h).d;
const fila = (ss, h, a) => filas(ss, h).find(f => f[0] === a);

test('primera vez: crea la hoja, carga el historial y separa por plaza', () => {
  const drive = [], r = correr(drive, '2026-12-31');
  assert.ifError(r.error);
  const ss = drive[0];
  assert.equal(drive.length, 1); assert.equal(ss.hojas[0].n, 'Resumen'); assert.equal(ss.hojas.length, 1 + 15 + 1 + 5);
  assert.deepEqual([...fila(ss, 'Macroplaza Mérida', '2026-12')], ['2026-12', 20, 200, 10, 0.05, 2, 4, 5]);
  assert.equal(fila(ss, 'Macroplaza Mérida', 'Total')[1], 240);
  assert.equal(fila(ss, 'Macroplaza Mérida', 'local')[1], 20); // agrupa la misma palabra
  assert.equal(fila(ss, 'Vista Norte', '2026-12')[1], 0);
  assert.equal(fila(ss, 'Resumen', 'Total')[1], 30); assert.equal(fila(ss, 'Resumen', 'Sin asignar')[1], 10);
  assert.equal(fila(ss, 'Resumen', 'Total')[9], 0);
  assert.equal(ss.copias.length, 0); // no corta noviembre al estrenarse
});
test('reutiliza la hoja, corta el día 5 una sola vez y congela el mes', () => {
  const drive = [], config = { CORREOS_CORTE: ['a@x.com'] };
  correr(drive, '2026-12-31', { config });
  const ss = drive[0];
  let r = correr(drive, '2027-01-04', { config });
  assert.ifError(r.error); assert.equal(drive.length, 1); assert.equal(ss.copias.length, 0);
  assert.equal(r.consultas.length, 6); // solo mes en curso y anterior
  r = correr(drive, '2027-01-05', { config, clics: 7 });
  assert.ifError(r.error); assert.equal(ss.copias.length, 1); assert.equal(r.correos.length, 1);
  assert.match(r.correos[0][2], /format=xlsx/);
  assert.ok(filas(ss.copias[0], 'Resumen').some(f => f[0] === 'Mes 2026-12'));
  assert.ok(!fila(ss.copias[0], 'Macroplaza Mérida', '2027-01'));
  assert.equal(fila(ss.copias[0], 'Macroplaza Mérida', 'Total')[1], 240);
  r = correr(drive, '2027-01-05', { config, clics: 99 });
  assert.equal(ss.copias.length, 1); assert.equal(r.correos.length, 0);
  assert.equal(fila(ss, 'Macroplaza Mérida', '2026-12')[3], 14); assert.equal(fila(ss, 'Macroplaza Mérida', '2027-01')[3], 198);
  assert.equal(filas(ss, 'Campañas').filter(f => f[0] === '2026-12').length, 3);
});
test('un mes que falla se reintenta y detiene el corte', () => {
  const drive = [], config = { CORREO_ERRORES: 'e@x.com' };
  correr(drive, '2026-12-31', { config });
  let r = correr(drive, '2027-01-05', { config, falla: '2026-12' });
  assert.match(r.error.message, /sin permiso/); assert.equal(r.correos.length, 1);
  assert.equal(drive[0].copias.length, 0); assert.equal(fila(drive[0], 'Macroplaza Mérida', '2026-12')[1], 20);
  assert.equal(correr(drive, '2027-01-05', { config, falla: '2026-12' }).correos.length, 0);
  assert.ifError(correr(drive, '2027-01-06', { config }).error); assert.equal(drive[0].copias.length, 1);
});
test('cambiar la pestaña Plazas corrige también el historial', () => {
  const drive = []; correr(drive, '2026-12-31');
  filas(drive[0], 'Plazas').push(['Plaza Nueva', 'generica']);
  assert.ifError(correr(drive, '2026-12-31').error);
  assert.equal(fila(drive[0], 'Plaza Nueva', 'Total')[1], 120);
});
test('administrador (MCC): solo cuentas de Conquer', () => {
  const r = correr([], '2026-12-31', { mcc: true });
  assert.ifError(r.error); assert.ok(r.consultas.every(q => q.startsWith('Plazas Conquer')));
});
test('mensual el día 1: agrega el mes cerrado completo y hace su corte', () => {
  const drive = [], mensual = { SOLO_MESES_CERRADOS: true, DIA_CORTE: 1 };
  correr(drive, '2026-12-31'); // hoja que ya existía, creada con la versión por hora
  const ss = drive[0];
  let r = correr(drive, '2027-01-01', { config: mensual, clics: 7 });
  assert.ifError(r.error); assert.equal(ss.copias.length, 1); assert.match(ss.copias[0].nombre, /2026-12/);
  assert.equal(fila(ss, 'Macroplaza Mérida', '2026-12')[3], 14); // diciembre se relee completo
  assert.ok(!fila(ss, 'Macroplaza Mérida', '2027-01'));
  assert.ok(filas(ss, 'Resumen').some(f => f[0] === 'Mes 2026-12'));
  r = correr(drive, '2027-01-15', { config: mensual, clics: 99 });
  assert.ifError(r.error); assert.equal(ss.copias.length, 1); assert.equal(fila(ss, 'Macroplaza Mérida', '2026-12')[3], 14);
  assert.ifError(correr(drive, '2027-02-01', { config: mensual }).error);
  assert.equal(ss.copias.length, 2); assert.ok(fila(ss, 'Macroplaza Mérida', '2027-01'));
});
test('empezar en 2027: limpia 2026, no corta diciembre y se puede revertir', () => {
  const drive = [], config = { HISTORIAL_DESDE: '2027-01' };
  correr(drive, '2026-12-31');
  const ss = drive[0], meses = h => [...new Set(filas(ss, h).slice(1).map(f => f[0]).filter(Boolean))];
  let r = correr(drive, '2026-12-31', { config });
  assert.ifError(r.error); assert.equal(r.consultas.length, 0); assert.deepEqual(meses('Campañas'), []);
  assert.ok(filas(ss, 'Resumen').some(f => f[0] === 'Mes 2027-01')); assert.equal(fila(ss, 'Resumen', 'Total')[1], 0);
  assert.ifError(correr(drive, '2027-01-05', { config }).error);
  assert.equal(ss.copias.length, 0); assert.deepEqual(meses('Campañas'), ['2027-01']);
  assert.ok(!filas(ss, 'Resumen').some(f => f[0] === 'Mes 2026-12'));
  assert.ifError(correr(drive, '2027-02-05', { config }).error);
  assert.equal(ss.copias.length, 1); assert.match(ss.copias[0].nombre, /2027-01/);
  assert.ifError(correr(drive, '2027-02-05').error);
  assert.equal(meses('Campañas').length, 14); // al regresar la fecha, 2026 se recarga
});
