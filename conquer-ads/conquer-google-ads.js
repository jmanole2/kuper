/**
 * Conquer · Google Ads → Google Sheets (en vivo + corte mensual)
 * Kuper Media
 *
 * Programar "Cada hora" en Google Ads. En cada ejecución:
 *  1. Actualiza el mes en curso de todas las cuentas de Conquer.
 *  2. Actualiza también el mes anterior, hasta que se hace su corte.
 *  3. El día 5 (DIA_CORTE) guarda el mes anterior como una copia fija
 *     de la hoja, manda el enlace (también en Excel) y ya no lo modifica.
 *
 * Solo lee de Google Ads: no cambia campañas, pujas ni presupuestos.
 */

const CONFIG = {
  SPREADSHEET_URL: 'https://docs.google.com/spreadsheets/d/10xh1cedk62wZICMiLlGEP88QrIZxdmGSNd-Sqy4N1do/edit',

  // Si se instala en la cuenta de administrador (MCC), qué cuentas incluir:
  // por ID, por ejemplo ['123-456-7890', '234-567-8901'] ...
  CUENTAS: [],
  // ... o, si CUENTAS está vacío, todas las que tengan este texto en el nombre.
  CUENTAS_CON_NOMBRE: 'conquer',

  // Día del mes en que se cierra el mes anterior.
  DIA_CORTE: 5,

  // Quién recibe el aviso del corte y acceso de lectura a la copia. Puede ir vacío.
  CORREOS_CORTE: [],
  // Quién recibe el aviso si algo falla. Puede ir vacío.
  CORREO_ERRORES: '',

  // [] = funcionamiento normal.
  // Para cargar historial, una sola vez: ['2026'] (año) o ['2026-11'] (mes).
  MESES: [],

  // Términos de búsqueda por mes y cuenta (los de mayor inversión).
  MAX_TERMINOS: 500,
};

const ZONA = 'America/Mexico_City';
const SIN_PLAZA = 'Sin asignar';
const CORTE = 'CORTE MENSUAL';

// texto: columnas que deben guardarse como texto. costo: posición del costo (desde 0).
const TABLAS = {
  campanas: { hoja: 'Campañas', columnas: 12, costo: 9, texto: [1, 2, 3, 4, 5, 6, 7] },
  keywords: { hoja: 'Palabras clave', columnas: 12, costo: 10, texto: [1, 2, 3, 4, 5, 6, 7] },
  terminos: { hoja: 'Términos de búsqueda', columnas: 10, costo: 8, texto: [1, 2, 3, 4, 5, 6] },
};

const TIPOS = {
  SEARCH: 'Búsqueda', PERFORMANCE_MAX: 'Máximo rendimiento', DISPLAY: 'Display', VIDEO: 'Video',
  DEMAND_GEN: 'Demand Gen', DISCOVERY: 'Discovery', SHOPPING: 'Shopping', LOCAL: 'Local',
  SMART: 'Inteligente', MULTI_CHANNEL: 'App',
};
const ESTADOS = { ENABLED: 'Activa', PAUSED: 'Pausada', REMOVED: 'Eliminada' };
const CONCORDANCIAS = { EXACT: 'Exacta', PHRASE: 'Frase', BROAD: 'Amplia' };

function main() {
  const ss = SpreadsheetApp.openByUrl(CONFIG.SPREADSHEET_URL);
  const plazas = leerPlazas(ss);
  const bitacora = leerBitacora(ss);
  const hoy = fechaDeHoy();
  const normal = CONFIG.MESES.length === 0;
  const cortePendiente = normal && !bitacora[llave(hoy.mesAnterior, CORTE)];
  const meses = normal
    ? (cortePendiente ? [hoy.mesAnterior, hoy.mes] : [hoy.mes])
    : expandirMeses(CONFIG.MESES, hoy);
  const mesNuevo = normal && !Object.keys(bitacora).some(function (k) { return bitacora[k][1] === hoy.mes; });
  Logger.log('Meses a actualizar: ' + meses.join(', '));

  const datos = { campanas: [], keywords: [], terminos: [] };
  const listos = {}; // mes + cuenta leídos completos: solo esos se reemplazan
  const errores = [];
  const erroresNuevos = [];
  const monedas = {};

  recorrerCuentas(function () {
    const cuenta = AdsApp.currentAccount();
    const nombre = cuenta.getName() + ' (' + cuenta.getCustomerId() + ')';
    const moneda = cuenta.getCurrencyCode();
    monedas[moneda] = true;
    meses.forEach(function (mes) {
      const k = llave(mes, nombre);
      try {
        const rango = rangoDelMes(mes);
        const c = leerCampanas(mes, rango, nombre, plazas);
        const w = leerKeywords(mes, rango, nombre, plazas);
        const t = leerTerminos(mes, rango, nombre, plazas);
        datos.campanas = datos.campanas.concat(c);
        datos.keywords = datos.keywords.concat(w);
        datos.terminos = datos.terminos.concat(t);
        listos[k] = true;
        bitacora[k] = [ahora(), mes, nombre, c.length, w.length, t.length, moneda, 'OK'];
        Logger.log(mes + ' · ' + nombre + ': ' + c.length + ' campañas, ' + w.length +
          ' palabras clave, ' + t.length + ' términos');
      } catch (e) {
        const msg = mes + ' · ' + nombre + ': ' + e.message;
        errores.push(msg);
        // Se avisa por correo solo la primera vez, no cada hora.
        if (!bitacora[k] || String(bitacora[k][7]).indexOf('Error') !== 0) erroresNuevos.push(msg);
        bitacora[k] = [ahora(), mes, nombre, '', '', '', moneda, 'Error: ' + e.message];
      }
    });
  });

  Object.keys(TABLAS).forEach(function (t) { reemplazar(ss, TABLAS[t], listos, datos[t]); });
  if (Object.keys(monedas).length > 1) {
    Logger.log('AVISO: hay cuentas en monedas distintas (' + Object.keys(monedas).join(', ') +
      '). Los totales de la hoja las suman sin convertir.');
  }

  // Al empezar un mes, la hoja en vivo pasa a mostrarlo.
  if (mesNuevo) mostrarMes(ss, hoy.mes);
  escribirBitacora(ss, bitacora);

  if (errores.length > 0) {
    const texto = 'El reporte de Google Ads de Conquer tuvo errores:\n\n' + errores.join('\n');
    if (CONFIG.CORREO_ERRORES && erroresNuevos.length > 0) {
      MailApp.sendEmail(CONFIG.CORREO_ERRORES, 'Error en el reporte Google Ads Conquer', texto);
    }
    throw new Error(texto); // sin corte: se reintenta en la siguiente ejecución
  }

  if (cortePendiente && hoy.dia >= CONFIG.DIA_CORTE) hacerCorte(ss, hoy.mesAnterior, bitacora);
}

// ---------- Cuentas ----------

function recorrerCuentas(procesar) {
  if (typeof AdsManagerApp === 'undefined') { // instalado en una sola cuenta
    procesar();
    return;
  }
  const ids = CONFIG.CUENTAS.map(soloDigitos);
  const filtro = normalizar(CONFIG.CUENTAS_CON_NOMBRE);
  if (ids.length === 0 && !filtro) throw new Error('Llena CUENTAS o CUENTAS_CON_NOMBRE en CONFIG.');

  const elegidas = [];
  const vistas = [];
  const encontradas = {};
  const it = AdsManagerApp.accounts().get();
  while (it.hasNext()) {
    const c = it.next();
    const id = soloDigitos(c.getCustomerId());
    vistas.push(c.getName() + ' (' + c.getCustomerId() + ')');
    if (ids.length > 0 ? ids.indexOf(id) !== -1 : normalizar(c.getName()).indexOf(filtro) !== -1) {
      elegidas.push(c);
      encontradas[id] = true;
    }
  }
  const faltan = ids.filter(function (id) { return !encontradas[id]; });
  if (elegidas.length === 0 || faltan.length > 0) {
    throw new Error((faltan.length > 0 ? 'No encuentro estas cuentas: ' + faltan.join(', ')
      : 'Ninguna cuenta tiene "' + CONFIG.CUENTAS_CON_NOMBRE + '" en el nombre') +
      '. Cuentas disponibles: ' + vistas.join('; '));
  }
  Logger.log(elegidas.length + ' cuentas incluidas de ' + vistas.length + ' en el administrador');
  elegidas.forEach(function (c) {
    AdsManagerApp.select(c);
    procesar();
  });
}

// ---------- Lectura de Google Ads ----------

function consultar(select, desde, rango, extra, fila) {
  const it = AdsApp.search('SELECT ' + select + ' FROM ' + desde +
    " WHERE segments.date BETWEEN '" + rango.desde + "' AND '" + rango.hasta + "'" +
    ' AND metrics.impressions > 0' + (extra || ''));
  const filas = [];
  while (it.hasNext()) filas.push(fila(it.next()));
  return filas;
}

function leerCampanas(mes, rango, cuenta, plazas) {
  return consultar('campaign.id, campaign.name, campaign.advertising_channel_type, campaign.status, ' +
    'metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value',
    'campaign', rango, '', function (r) {
      return [mes, cuenta, plazaDe(r.campaign.name, plazas), r.campaign.name, String(r.campaign.id),
        TIPOS[r.campaign.advertisingChannelType] || r.campaign.advertisingChannelType,
        ESTADOS[r.campaign.status] || r.campaign.status,
        num(r.metrics.impressions), num(r.metrics.clicks), dinero(r.metrics.costMicros),
        redondear(num(r.metrics.conversions)), redondear(num(r.metrics.conversionsValue))];
    });
}

function leerKeywords(mes, rango, cuenta, plazas) {
  return consultar('campaign.name, ad_group.name, ad_group_criterion.keyword.text, ' +
    'ad_group_criterion.keyword.match_type, ad_group_criterion.quality_info.quality_score, ' +
    'metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions',
    'keyword_view', rango, '', function (r) {
      const crit = r.adGroupCriterion || {};
      const kw = crit.keyword || {};
      const calidad = crit.qualityInfo && crit.qualityInfo.qualityScore;
      return [mes, cuenta, plazaDe(r.campaign.name, plazas), r.campaign.name, r.adGroup.name,
        kw.text || '', CONCORDANCIAS[kw.matchType] || kw.matchType || '', calidad ? num(calidad) : '',
        num(r.metrics.impressions), num(r.metrics.clicks), dinero(r.metrics.costMicros),
        redondear(num(r.metrics.conversions))];
    });
}

function leerTerminos(mes, rango, cuenta, plazas) {
  return consultar('search_term_view.search_term, campaign.name, ad_group.name, ' +
    'metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions',
    'search_term_view', rango, ' ORDER BY metrics.cost_micros DESC LIMIT ' + CONFIG.MAX_TERMINOS,
    function (r) {
      return [mes, cuenta, plazaDe(r.campaign.name, plazas), r.campaign.name, r.adGroup.name,
        r.searchTermView.searchTerm, num(r.metrics.impressions), num(r.metrics.clicks),
        dinero(r.metrics.costMicros), redondear(num(r.metrics.conversions))];
    });
}

// ---------- Escritura en la hoja ----------

/** Cambia las filas de los meses y cuentas leídos; conserva todas las demás. */
function reemplazar(ss, tabla, listos, nuevas) {
  const hoja = pestana(ss, tabla.hoja);
  const ultima = hoja.getLastRow();
  const previas = ultima > 1 ? hoja.getRange(2, 1, ultima - 1, tabla.columnas).getValues() : [];
  const todas = previas.filter(function (f) {
    return f[0] !== '' && !listos[llave(f[0], f[1])];
  }).concat(nuevas);
  todas.sort(function (a, b) {
    return comparar(b[0], a[0]) || comparar(a[1], b[1]) || comparar(a[2], b[2]) ||
      num(b[tabla.costo]) - num(a[tabla.costo]);
  });
  escribir(hoja, todas, tabla.columnas, tabla.texto, ultima);
}

function escribir(hoja, filas, columnas, texto, ultima) {
  const n = filas.length;
  if (n > 0) {
    const faltan = n + 1 - hoja.getMaxRows();
    if (faltan > 0) hoja.insertRowsAfter(hoja.getMaxRows(), faltan);
    // Como texto, para que "10-12" no se vuelva fecha.
    texto.forEach(function (c) { hoja.getRange(2, c, n, 1).setNumberFormat('@'); });
    hoja.getRange(2, 1, n, columnas).setValues(filas.map(function (f) {
      return f.map(function (v) { return typeof v === 'string' && v.charAt(0) === '=' ? ' ' + v : v; });
    }));
  }
  const sobran = ultima - 1 - n;
  if (sobran > 0) hoja.getRange(n + 2, 1, sobran, columnas).clearContent();
}

/** Una fila por mes y cuenta, con su última actualización. */
function leerBitacora(ss) {
  const hoja = pestana(ss, 'Bitácora');
  const mapa = {};
  if (hoja.getLastRow() > 1) {
    hoja.getRange(2, 1, hoja.getLastRow() - 1, 8).getValues().forEach(function (f) {
      if (f[1] !== '') mapa[llave(f[1], f[2])] = f;
    });
  }
  return mapa;
}

function escribirBitacora(ss, mapa) {
  const hoja = pestana(ss, 'Bitácora');
  const filas = Object.keys(mapa).map(function (k) { return mapa[k]; });
  filas.sort(function (a, b) { return comparar(b[1], a[1]) || comparar(a[2], b[2]); });
  escribir(hoja, filas, 8, [1, 2, 3, 7, 8], hoja.getLastRow());
}

function mostrarMes(ss, mes) {
  pestana(ss, 'Acumulado').getRange('B2').setValue(Number(mes.slice(0, 4)));
  pestana(ss, 'Resumen').getRange('B3').setNumberFormat('@').setValue(mes);
}

// ---------- Corte mensual ----------

function hacerCorte(ss, mes, bitacora) {
  SpreadsheetApp.flush();
  const copia = ss.copy('Conquer · Google Ads · Corte ' + mes);
  mostrarMes(copia, mes);
  // Se registra antes de avisar: un fallo del correo no debe crear otra copia.
  bitacora[llave(mes, CORTE)] = [ahora(), mes, CORTE, '', '', '', '', 'OK ' + copia.getUrl()];
  escribirBitacora(ss, bitacora);
  Logger.log('Corte de ' + mes + ': ' + copia.getUrl());

  if (CONFIG.CORREOS_CORTE.length > 0) {
    copia.addViewers(CONFIG.CORREOS_CORTE);
    MailApp.sendEmail(CONFIG.CORREOS_CORTE.join(','), 'Conquer · Reporte Google Ads ' + mes,
      'Ya está el corte de Google Ads de ' + mes + '.\n\n' +
      'Ver en línea: ' + copia.getUrl() + '\n' +
      'Descargar en Excel: https://docs.google.com/spreadsheets/d/' + copia.getId() + '/export?format=xlsx\n\n' +
      'Hoja en vivo: ' + CONFIG.SPREADSHEET_URL);
  }
}

// ---------- Plazas ----------

function leerPlazas(ss) {
  const hoja = pestana(ss, 'Plazas');
  if (hoja.getLastRow() < 2) return [];
  return hoja.getRange(2, 1, hoja.getLastRow() - 1, 2).getValues()
    .filter(function (f) { return f[0] !== ''; })
    .map(function (f) {
      return {
        plaza: String(f[0]).trim(),
        textos: String(f[1]).split(',').map(normalizar).filter(function (t) { return t !== ''; }),
      };
    });
}

function plazaDe(campana, plazas) {
  const n = normalizar(campana);
  for (let i = 0; i < plazas.length; i++) {
    if (plazas[i].textos.some(function (t) { return n.indexOf(t) !== -1; })) return plazas[i].plaza;
  }
  return SIN_PLAZA;
}

// ---------- Fechas ----------

function fechaDeHoy() {
  const p = Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd').split('-').map(Number);
  return {
    dia: p[2],
    mes: claveMes(p[0], p[1]),
    mesAnterior: p[1] === 1 ? claveMes(p[0] - 1, 12) : claveMes(p[0], p[1] - 1),
  };
}

function ahora() {
  return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HH:mm');
}

function expandirMeses(lista, hoy) {
  const salida = [];
  lista.forEach(function (item) {
    const s = String(item).trim();
    if (/^\d{4}$/.test(s)) {
      for (let m = 1; m <= 12; m++) {
        if (claveMes(Number(s), m) <= hoy.mes) salida.push(claveMes(Number(s), m));
      }
    } else if (/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) {
      salida.push(s);
    } else {
      throw new Error('Mes no válido en CONFIG.MESES: ' + s + ' (usa "aaaa" o "aaaa-mm")');
    }
  });
  return salida;
}

function rangoDelMes(mes) {
  const ultimo = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  return { desde: mes + '-01', hasta: mes + '-' + ultimo };
}

function claveMes(anio, mes) { return anio + '-' + (mes < 10 ? '0' : '') + mes; }

// ---------- Utilidades ----------

function pestana(ss, nombre) {
  const hoja = ss.getSheetByName(nombre);
  if (!hoja) throw new Error('No encuentro la pestaña "' + nombre + '"');
  return hoja;
}
function llave(mes, cuenta) { return mes + '|' + cuenta; }
function comparar(a, b) { return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0; }
function soloDigitos(v) { return String(v).replace(/\D/g, ''); }
function normalizar(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}
function num(v) { const n = Number(v); return isNaN(n) ? 0 : n; }
function redondear(n) { return Math.round(n * 100) / 100; }
function dinero(micros) { return redondear(num(micros) / 1000000); }
