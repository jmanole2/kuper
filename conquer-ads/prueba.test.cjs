// Simula Google Ads y Sheets. Ejecutar: node --test conquer-ads/prueba.test.cjs
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const codigo = require('node:fs').readFileSync(__dirname + '/conquer-google-ads.js', 'utf8');

class Hoja {
  constructor(filas = [['h']], max = 1000) { this.d = filas.map(f => [...f]); this.max = max; }
  getLastRow() { let n = this.d.length; while (n && !(this.d[n - 1] || []).some(v => v !== '' && v !== undefined)) n--; return n; }
  getMaxRows() { return this.max; }
  insertRowsAfter(_, n) { this.max += n; }
  getRange(r, c, n = 1, m = 1) {
    if (r === 'B2') [r, c] = [2, 2]; else if (r === 'B3') [r, c] = [3, 2];
    assert.ok(r + n - 1 <= this.max, 'rango fuera de la hoja');
    const h = this;
    const poner = f => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) (h.d[r - 1 + i] ??= [])[c - 1 + j] = f(i, j); };
    return {
      getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => h.d[r - 1 + i]?.[c - 1 + j] ?? '')),
      setValues(v) { assert.equal(v.length, n); v.forEach(f => assert.equal(f.length, m)); poner((i, j) => v[i][j]); return this; },
      setValue(v) { poner(() => v); return this; }, setNumberFormat() { return this; }, clearContent() { poner(() => ''); },
    };
  }
}
class Libro {
  constructor(h) { this.h = h; this.copias = []; }
  getSheetByName(n) { return this.h[n]; }
  copy(nombre) {
    const c = new Libro(Object.fromEntries(Object.entries(this.h).map(([k, v]) => [k, new Hoja(v.d, v.max)])));
    c.nombre = nombre; c.addViewers = v => { c.lectores = v; }; c.getUrl = () => 'url:' + nombre; c.getId = () => 'ID';
    this.copias.push(c); return c;
  }
}
const libro = () => new Libro({
  Campañas: new Hoja(), 'Palabras clave': new Hoja(), 'Términos de búsqueda': new Hoja([['h']], 3), Bitácora: new Hoja(),
  Resumen: new Hoja([['t'], [], ['Mes', '2026-11']]), Acumulado: new Hoja([['t'], ['Año', 2026]]),
  Plazas: new Hoja([['Plaza', 'Texto'], ['Macroplaza Mérida', 'merida'], ['Vista Norte', 'vista norte']]),
});
const cuenta = (n, id) => ({ getName: () => n, getCustomerId: () => id, getCurrencyCode: () => 'MXN' });
const CUENTAS = [cuenta('Conquer Mérida', '111-111-1111'), cuenta('CONQUER Norte', '222-222-2222'), cuenta('Otro cliente', '333-333-3333')];

function correr(ss, fecha, { config = {}, mcc = true, falla = '', clics = 5 } = {}) {
  let actual = mcc ? null : CUENTAS[0];
  const correos = [], consultas = [];
  const iter = a => ({ i: 0, hasNext() { return this.i < a.length; }, next() { return a[this.i++]; } });
  const ctx = {
    Logger: { log() {} }, MailApp: { sendEmail: (...a) => correos.push(a) },
    SpreadsheetApp: { openByUrl: () => ss, flush() {} },
    Utilities: { formatDate: (_, z, f) => f.includes('HH') ? fecha + ' 10:00' : fecha },
    AdsApp: { currentAccount: () => actual, search(q) {
      if (falla && actual.getName() === falla) throw new Error('sin permiso');
      consultas.push(actual.getName() + ' ' + q);
      const metrics = { impressions: '100', clicks: clics, costMicros: '12345678', conversions: 1.005, conversionsValue: 0 };
      const campaign = { id: '9', name: actual === CUENTAS[0] ? 'Búsqueda MÉRIDA' : 'Genérica', advertisingChannelType: 'SEARCH', status: 'ENABLED' };
      const r = { campaign, metrics, adGroup: { name: 'g' }, adGroupCriterion: { keyword: { text: 'local', matchType: 'EXACT' } }, searchTermView: { searchTerm: '10-12' } };
      return iter(q.includes('FROM search_term_view') ? [r, r, r] : [r]);
    } },
  };
  if (mcc) ctx.AdsManagerApp = { accounts: () => ({ get: () => iter(CUENTAS) }), select: c => { actual = c; } };
  vm.createContext(ctx);
  vm.runInContext(codigo + '\nObject.assign(CONFIG, ' + JSON.stringify(config) + ');', ctx);
  let error; try { vm.runInContext('main()', ctx); } catch (e) { error = e; }
  return { correos, consultas, error };
}
const filas = (ss, h) => ss.h[h].d.slice(1).filter(f => f[0]);

test('ciclo completo: en vivo, corte el día 5 una sola vez y mes congelado', () => {
  const ss = libro(), config = { CORREOS_CORTE: ['a@x.com'] };
  let r = correr(ss, '2027-01-04', { config });
  assert.ifError(r.error);
  assert.deepEqual(filas(ss, 'Campañas').map(f => f[0] + f[1][0] + f[2]), ['2027-01CSin asignar', '2027-01CMacroplaza Mérida', '2026-12CSin asignar', '2026-12CMacroplaza Mérida']);
  assert.equal(filas(ss, 'Campañas')[0][9], 12.35);
  assert.equal(ss.copias.length, 0);
  assert.equal(ss.h.Resumen.d[2][1], '2027-01'); assert.equal(ss.h.Acumulado.d[1][1], 2027);
  assert.equal(filas(ss, 'Términos de búsqueda').length, 12);
  assert.ok(!r.consultas.some(q => q.startsWith('Otro')));

  r = correr(ss, '2027-01-05', { config, clics: 7 });
  assert.ifError(r.error);
  assert.equal(filas(ss, 'Campañas').length, 4); // no duplica
  assert.equal(ss.copias.length, 1);
  assert.equal(ss.copias[0].h.Resumen.d[2][1], '2026-12'); assert.equal(ss.copias[0].h.Acumulado.d[1][1], 2026);
  assert.equal(ss.h.Resumen.d[2][1], '2027-01');
  assert.equal(r.correos.length, 1); assert.match(r.correos[0][2], /format=xlsx/);

  r = correr(ss, '2027-01-05', { config, clics: 99 });
  assert.equal(ss.copias.length, 1); assert.equal(r.correos.length, 0);
  assert.deepEqual(filas(ss, 'Campañas').map(f => f[8]), [99, 99, 7, 7]); // diciembre ya no cambia
});
test('si falla una cuenta: conserva sus datos, no corta y avisa una vez', () => {
  const ss = libro(), config = { CORREO_ERRORES: 'e@x.com' };
  correr(ss, '2027-01-04', { config });
  let r = correr(ss, '2027-01-05', { config, falla: 'CONQUER Norte', clics: 8 });
  assert.match(r.error.message, /sin permiso/);
  assert.deepEqual(filas(ss, 'Campañas').map(f => f[8]), [5, 8, 5, 8]);
  assert.equal(ss.copias.length, 0); assert.equal(r.correos.length, 1);
  assert.equal(correr(ss, '2027-01-05', { config, falla: 'CONQUER Norte' }).correos.length, 0);
  assert.ifError(correr(ss, '2027-01-06', { config }).error);
  assert.equal(ss.copias.length, 1); // corte recuperado al día siguiente
});
test('historial, cuenta individual e IDs', () => {
  const ss = libro();
  assert.ifError(correr(ss, '2027-01-02', { config: { MESES: ['2026'] }, mcc: false }).error);
  assert.equal(filas(ss, 'Campañas').length, 12); assert.equal(ss.copias.length, 0);
  assert.equal(correr(libro(), '2027-01-02', { config: { CUENTAS: ['333-333-3333'] } }).consultas.every(q => q.startsWith('Otro')), true);
  assert.match(correr(libro(), '2027-01-02', { config: { CUENTAS: ['999-999-9999'] } }).error.message, /9999999999.*Otro cliente/);
  assert.match(correr(libro(), '2027-01-02', { config: { CUENTAS_CON_NOMBRE: 'zzz' } }).error.message, /Ninguna cuenta/);
});
