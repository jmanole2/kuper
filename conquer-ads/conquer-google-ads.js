/**
 * Conquer · Google Ads por plaza
 * Kuper Media
 *
 * La primera vez crea la hoja "Conquer · Google Ads por plaza" en el Drive de quien
 * autoriza el script y carga el historial. Programado "Hourly", en cada ejecución:
 *  1. Actualiza el mes en curso (y el anterior, hasta su corte).
 *  2. Reescribe el Resumen y una pestaña por plaza.
 *  3. El día 5 guarda el mes anterior como copia fija y manda el enlace en Excel.
 *
 * Solo lee de Google Ads: no cambia campañas, pujas ni presupuestos.
 */

const CONFIG = {
  // Quién recibe el corte mensual y acceso de lectura a esa copia. Ej.: ['a@x.com', 'b@x.com']
  CORREOS_CORTE: [],
  // Quién recibe el aviso si algo falla. Puede ir vacío.
  CORREO_ERRORES: '',

  // true = solo meses completos (programado "Monthly", día 1).
  // false = incluye el mes en curso (programado "Hourly").
  SOLO_MESES_CERRADOS: false,
  // A partir de qué día se cierra el mes anterior.
  DIA_CORTE: 5,
  // Primer mes del reporte. Lo anterior no se muestra ni se guarda en la hoja
  // (sigue en Google Ads: si pones una fecha más antigua, se vuelve a cargar).
  HISTORIAL_DESDE: '2027-01',
  NOMBRE_HOJA: 'Conquer · Google Ads por plaza',

  // Solo si se instala en una cuenta de administrador (MCC): IDs de las cuentas a incluir
  // o, si está vacío, todas las que tengan este texto en el nombre.
  CUENTAS: [],
  CUENTAS_CON_NOMBRE: 'conquer',

  // Términos de búsqueda por mes y cuenta (los de mayor inversión).
  MAX_TERMINOS: 500,
};

// Plaza y textos que la identifican en el nombre de la campaña. Solo se usa al crear
// la hoja; después se edita en la pestaña "Plazas".
const PLAZAS_INICIALES = [
  ['Macroplaza Mérida', 'merida'],
  ['Macroplaza Puerto Vallarta', 'vallarta'],
  ['Candiles Querétaro', 'candiles, queretaro'],
  ['Bella Oaxaca', 'oaxaca'],
  ['Bella Valladolid', 'valladolid'],
  ['Mía Santiago', 'santiago'],
  ['Mia Metepec', 'metepec'],
  ['Mía Zinacantepec', 'zinacantepec'],
  ['Pabellón Reforma', 'pabellon, reforma'],
  ['Fuente San Gaspar', 'gaspar'],
  ['Mi Centro Ricardo B. Anaya', 'ricardo, anaya'],
  ['Mi Centro Ciudad Guzmán', 'guzman'],
  ['Mi Centro Hilamas', 'hilamas'],
  ['Mi Centro Paso Limón', 'paso limon, limon'],
  ['Vista Norte', 'vista norte'],
];

const ZONA = 'America/Mexico_City';
const SIN_PLAZA = 'Sin asignar';
const CORTE = 'CORTE MENSUAL';
const AZUL = '#1f3863';
const PESOS = '"$"#,##0.00', ENTERO = '#,##0', DECIMAL = '#,##0.0', PORCENTAJE = '0.0%', VARIACION = '+0.0%;-0.0%;0.0%';

// texto: columnas que deben guardarse como texto. costo: posición del costo (desde 0);
// después de clics/costo vienen las conversiones.
const TABLAS = {
  campanas: { hoja: 'Campañas', costo: 9, texto: [1, 2, 3, 4, 5, 6, 7],
    titulos: ['Mes', 'Cuenta', 'Plaza', 'Campaña', 'ID campaña', 'Tipo', 'Estado', 'Impresiones', 'Clics', 'Costo', 'Conversiones', 'Valor de conversiones'] },
  keywords: { hoja: 'Palabras clave', costo: 10, texto: [1, 2, 3, 4, 5, 6, 7],
    titulos: ['Mes', 'Cuenta', 'Plaza', 'Campaña', 'Grupo de anuncios', 'Palabra clave', 'Concordancia', 'Nivel de calidad', 'Impresiones', 'Clics', 'Costo', 'Conversiones'] },
  terminos: { hoja: 'Términos de búsqueda', costo: 8, texto: [1, 2, 3, 4, 5, 6],
    titulos: ['Mes', 'Cuenta', 'Plaza', 'Campaña', 'Grupo de anuncios', 'Término de búsqueda', 'Impresiones', 'Clics', 'Costo', 'Conversiones'] },
};
const TITULOS_BITACORA = ['Fecha de ejecución', 'Mes', 'Cuenta', 'Campañas', 'Palabras clave', 'Términos de búsqueda', 'Moneda', 'Resultado'];
const MEDIDAS = ['Inversión', 'Impresiones', 'Clics', 'CTR', 'CPC promedio', 'Conversiones', 'Costo por conversión'];
const FORMATOS = [PESOS, ENTERO, ENTERO, PORCENTAJE, PESOS, DECIMAL, PESOS];

const TIPOS = {
  SEARCH: 'Búsqueda', PERFORMANCE_MAX: 'Máximo rendimiento', DISPLAY: 'Display', VIDEO: 'Video',
  DEMAND_GEN: 'Demand Gen', DISCOVERY: 'Discovery', SHOPPING: 'Shopping', LOCAL: 'Local',
  SMART: 'Inteligente', MULTI_CHANNEL: 'App',
};
const ESTADOS = { ENABLED: 'Activa', PAUSED: 'Pausada', REMOVED: 'Eliminada' };
const CONCORDANCIAS = { EXACT: 'Exacta', PHRASE: 'Frase', BROAD: 'Amplia' };

function main() {
  const abierta = abrirHoja();
  const ss = abierta.ss;
  Logger.log('HOJA: ' + ss.getUrl());
  const plazas = leerPlazas(ss);
  const bitacora = leerBitacora(ss);
  const hoy = fechaDeHoy();
  const ultimoMes = CONFIG.SOLO_MESES_CERRADOS ? hoy.mesAnterior : hoy.mes;
  const claveCorte = llave(hoy.mesAnterior, CORTE);
  // Si la hoja se estrena después del día de corte, el primer corte es el del mes siguiente.
  if (abierta.nueva && hoy.dia >= CONFIG.DIA_CORTE) {
    bitacora[claveCorte] = [ahora(), hoy.mesAnterior, CORTE, '', '', '', '', 'Omitido: la hoja se creó después'];
  }
  const cortePendiente = hoy.mesAnterior >= CONFIG.HISTORIAL_DESDE && !bitacora[claveCorte];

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
    mesesEntre(CONFIG.HISTORIAL_DESDE, ultimoMes).forEach(function (mes) {
      const k = llave(mes, nombre);
      const yaCargado = bitacora[k] && String(bitacora[k][7]) === 'OK';
      if (yaCargado && mes !== hoy.mes && !(mes === hoy.mesAnterior && cortePendiente)) return;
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
        // Se avisa por correo solo la primera vez, no en cada ejecución.
        if (!bitacora[k] || String(bitacora[k][7]).indexOf('Error') !== 0) erroresNuevos.push(msg);
        bitacora[k] = [ahora(), mes, nombre, '', '', '', moneda, 'Error: ' + e.message];
      }
    });
  });
  if (Object.keys(monedas).length > 1) {
    Logger.log('AVISO: hay cuentas en monedas distintas; los totales las suman sin convertir.');
  }

  // La plaza se recalcula siempre, para que un cambio en "Plazas" corrija también el historial.
  const todo = {};
  Object.keys(TABLAS).forEach(function (t) { todo[t] = reemplazar(ss, TABLAS[t], listos, datos[t], plazas); });
  // Antes del primer mes, la hoja lo muestra en ceros.
  pintarReporte(ss, todo, plazas, ultimoMes < CONFIG.HISTORIAL_DESDE ? CONFIG.HISTORIAL_DESDE : ultimoMes);
  escribirBitacora(ss, bitacora);

  if (errores.length > 0) {
    const texto = 'El reporte de Google Ads de Conquer tuvo errores:\n\n' + errores.join('\n');
    if (CONFIG.CORREO_ERRORES && erroresNuevos.length > 0) {
      MailApp.sendEmail(CONFIG.CORREO_ERRORES, 'Error en el reporte Google Ads Conquer', texto);
    }
    throw new Error(texto); // sin corte: se reintenta en la siguiente ejecución
  }

  if (cortePendiente && hoy.dia >= CONFIG.DIA_CORTE) hacerCorte(ss, hoy.mesAnterior, bitacora, todo, plazas);
  Logger.log('LISTO. Abre la hoja: ' + ss.getUrl());
}

// ---------- La hoja ----------

/** Abre la hoja por su nombre; si no existe, la crea con todas sus pestañas. */
function abrirHoja() {
  const it = DriveApp.getFilesByName(CONFIG.NOMBRE_HOJA);
  while (it.hasNext()) {
    const archivo = it.next();
    if (!archivo.isTrashed()) return { ss: SpreadsheetApp.openById(archivo.getId()), nueva: false };
  }
  const ss = SpreadsheetApp.create(CONFIG.NOMBRE_HOJA);
  ss.setSpreadsheetTimeZone(ZONA);
  ss.setSpreadsheetLocale('es_MX');
  ss.getSheets()[0].setName('Resumen');
  PLAZAS_INICIALES.forEach(function (p) { ss.insertSheet(nombrePestana(p[0]), ss.getSheets().length); });
  Object.keys(TABLAS).forEach(function (t) { nuevaTabla(ss, TABLAS[t].hoja, TABLAS[t].titulos); });
  nuevaTabla(ss, 'Plazas', ['Plaza', 'Texto a buscar en el nombre de la campaña (separado por comas)'])
    .getRange(2, 1, PLAZAS_INICIALES.length, 2).setValues(PLAZAS_INICIALES);
  nuevaTabla(ss, 'Bitácora', TITULOS_BITACORA);
  return { ss: ss, nueva: true };
}

function nuevaTabla(ss, nombre, titulos) {
  const hoja = ss.insertSheet(nombre, ss.getSheets().length);
  encabezado(hoja.getRange(1, 1, 1, titulos.length).setValues([titulos]));
  hoja.setFrozenRows(1);
  return hoja;
}

function encabezado(rango) {
  rango.setBackground(AZUL).setFontColor('#ffffff').setFontWeight('bold').setWrap(true);
}

// ---------- Reporte por plaza ----------

function pintarReporte(ss, todo, plazas, mes) {
  const nombres = plazas.map(function (p) { return p.plaza; });
  if (todo.campanas.some(function (f) { return f[2] === SIN_PLAZA; })) nombres.push(SIN_PLAZA);
  pintarResumen(pestana(ss, 'Resumen'), todo.campanas, nombres, mes);
  nombres.forEach(function (plaza) {
    const nombre = nombrePestana(plaza);
    const hoja = ss.getSheetByName(nombre) || ss.insertSheet(nombre, 1);
    pintarPlaza(hoja, plaza, todo, mes);
  });
}

function pintarResumen(hoja, campanas, nombres, mes) {
  const bloques = [mes, anterior(mes)].filter(function (m) { return m >= CONFIG.HISTORIAL_DESDE; }).map(function (m) {
    const previo = anterior(m);
    const fila = function (nombre, plaza) {
      const actual = sumar(campanas, TABLAS.campanas, m, plaza);
      const antes = sumar(campanas, TABLAS.campanas, previo, plaza);
      return [nombre].concat(medidas(actual), [antes.costo, antes.costo ? actual.costo / antes.costo - 1 : '']);
    };
    return {
      titulo: 'Mes ' + m,
      titulos: ['Plaza'].concat(MEDIDAS, ['Inversión mes anterior', 'Variación de la inversión']),
      filas: nombres.map(function (p) { return fila(p, p); }).concat([fila('Total', null)]),
      formatos: FORMATOS.concat([PESOS, VARIACION]),
      total: true,
    };
  });
  pintar(hoja, 'Conquer · Google Ads por plaza', bloques);
}

function pintarPlaza(hoja, plaza, todo, mes) {
  const meses = mesesEntre(CONFIG.HISTORIAL_DESDE, mes).reverse();
  const porMes = meses.map(function (m) { return [m].concat(medidas(sumar(todo.campanas, TABLAS.campanas, m, plaza))); });
  porMes.push(['Total'].concat(medidas(sumar(todo.campanas, TABLAS.campanas, null, plaza, mes))));
  const lista = function (titulo, columna, tabla, posicion, limite) {
    return {
      titulo: titulo + ' · ' + mes, titulos: [columna].concat(MEDIDAS), formatos: FORMATOS,
      filas: agrupar(todo[tabla], TABLAS[tabla], mes, plaza, posicion).slice(0, limite),
    };
  };
  pintar(hoja, plaza, [
    { titulo: 'Mes a mes', titulos: ['Mes'].concat(MEDIDAS), filas: porMes, formatos: FORMATOS, total: true },
    lista('Campañas', 'Campaña', 'campanas', 3, 100),
    lista('20 palabras clave con más inversión', 'Palabra clave', 'keywords', 5, 20),
    lista('20 búsquedas con más inversión', 'Término de búsqueda', 'terminos', 5, 20),
  ]);
}

/** Escribe un título y varios bloques de tabla, uno debajo de otro. */
function pintar(hoja, titulo, bloques) {
  const ancho = Math.max.apply(null, bloques.map(function (b) { return b.titulos.length; }));
  const rellenar = function (f) { return f.concat(new Array(ancho - f.length).fill('')); };
  const matriz = [rellenar([titulo]), rellenar(['Actualizado: ' + ahora()])];
  bloques.forEach(function (b) {
    matriz.push(rellenar([]), rellenar([b.titulo]), rellenar(b.titulos));
    b.inicio = matriz.length + 1;
    b.escritas = b.filas.length > 0 ? b.filas : [['Sin datos en este mes']];
    b.escritas.forEach(function (f) { matriz.push(rellenar(f)); });
  });

  hoja.clear();
  asegurarFilas(hoja, matriz.length);
  hoja.getRange(1, 1, matriz.length, 1).setNumberFormat('@'); // "2026-11" no debe volverse fecha
  hoja.getRange(1, 1, matriz.length, ancho).setValues(matriz.map(limpiar));
  hoja.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  bloques.forEach(function (b) {
    hoja.getRange(b.inicio - 2, 1).setFontWeight('bold').setFontSize(11);
    encabezado(hoja.getRange(b.inicio - 1, 1, 1, b.titulos.length));
    b.formatos.forEach(function (f, i) {
      hoja.getRange(b.inicio, i + 2, b.escritas.length, 1).setNumberFormat(f);
    });
    if (b.total) hoja.getRange(b.inicio + b.escritas.length - 1, 1, 1, ancho).setFontWeight('bold');
  });
  hoja.setColumnWidth(1, 300);
  hoja.setColumnWidths(2, ancho - 1, 115);
}

/** Suma un mes (null = todos, hasta "tope") y una plaza (null = todas). */
function sumar(filas, tabla, mes, plaza, tope) {
  const c = tabla.costo;
  return filas.reduce(function (s, f) {
    if ((mes ? f[0] === mes : f[0] <= tope) && (plaza === null || f[2] === plaza)) acumular(s, f, c);
    return s;
  }, vacio());
}

function agrupar(filas, tabla, mes, plaza, posicion) {
  const grupos = {};
  filas.forEach(function (f) {
    if (f[0] !== mes || f[2] !== plaza) return;
    const k = 'k' + f[posicion];
    if (!grupos[k]) grupos[k] = { nombre: f[posicion], s: vacio() };
    acumular(grupos[k].s, f, tabla.costo);
  });
  return Object.keys(grupos).map(function (k) { return grupos[k]; })
    .sort(function (a, b) { return b.s.costo - a.s.costo || b.s.clics - a.s.clics; })
    .map(function (g) { return [g.nombre].concat(medidas(g.s)); });
}

function vacio() { return { impresiones: 0, clics: 0, costo: 0, conversiones: 0 }; }
function acumular(s, f, c) {
  s.impresiones += num(f[c - 2]);
  s.clics += num(f[c - 1]);
  s.costo += num(f[c]);
  s.conversiones += num(f[c + 1]);
}
function medidas(s) {
  return [s.costo, s.impresiones, s.clics, s.impresiones ? s.clics / s.impresiones : 0,
    s.clics ? s.costo / s.clics : 0, s.conversiones, s.conversiones ? s.costo / s.conversiones : 0];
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

// ---------- Datos detallados ----------

/** Cambia las filas de los meses y cuentas leídos; conserva las demás. Devuelve todas. */
function reemplazar(ss, tabla, listos, nuevas, plazas) {
  const hoja = pestana(ss, tabla.hoja);
  const ultima = hoja.getLastRow();
  const n = tabla.titulos.length;
  const previas = ultima > 1 ? hoja.getRange(2, 1, ultima - 1, n).getValues() : [];
  const todas = previas.filter(function (f) {
    return f[0] !== '' && f[0] >= CONFIG.HISTORIAL_DESDE && !listos[llave(f[0], f[1])];
  }).concat(nuevas);
  todas.forEach(function (f) { f[2] = plazaDe(f[3], plazas); });
  todas.sort(function (a, b) {
    return comparar(b[0], a[0]) || comparar(a[1], b[1]) || comparar(a[2], b[2]) ||
      num(b[tabla.costo]) - num(a[tabla.costo]);
  });
  escribir(hoja, todas, n, tabla.texto, ultima);
  return todas;
}

function escribir(hoja, filas, columnas, texto, ultima) {
  const n = filas.length;
  if (n > 0) {
    asegurarFilas(hoja, n + 1);
    // Como texto, para que "10-12" no se vuelva fecha.
    texto.forEach(function (c) { hoja.getRange(2, c, n, 1).setNumberFormat('@'); });
    hoja.getRange(2, 1, n, columnas).setValues(filas.map(limpiar));
  }
  const sobran = ultima - 1 - n;
  if (sobran > 0) hoja.getRange(n + 2, 1, sobran, columnas).clearContent();
}

function asegurarFilas(hoja, n) {
  const faltan = n - hoja.getMaxRows();
  if (faltan > 0) hoja.insertRowsAfter(hoja.getMaxRows(), faltan);
}

/** Un texto que empieza con "=" no debe ejecutarse como fórmula. */
function limpiar(fila) {
  return fila.map(function (v) { return typeof v === 'string' && v.charAt(0) === '=' ? ' ' + v : v; });
}

/** Una fila por mes y cuenta, con su última actualización. */
function leerBitacora(ss) {
  const hoja = pestana(ss, 'Bitácora');
  const mapa = {};
  if (hoja.getLastRow() > 1) {
    hoja.getRange(2, 1, hoja.getLastRow() - 1, 8).getValues().forEach(function (f) {
      if (f[1] !== '' && f[1] >= CONFIG.HISTORIAL_DESDE) mapa[llave(f[1], f[2])] = f;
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

// ---------- Corte mensual ----------

function hacerCorte(ss, mes, bitacora, todo, plazas) {
  SpreadsheetApp.flush();
  const copia = ss.copy('Conquer · Google Ads · Corte ' + mes);
  // Se registra antes de seguir: un fallo posterior no debe crear otra copia.
  bitacora[llave(mes, CORTE)] = [ahora(), mes, CORTE, '', '', '', '', 'OK ' + copia.getUrl()];
  escribirBitacora(ss, bitacora);
  pintarReporte(copia, todo, plazas, mes);
  SpreadsheetApp.flush();
  Logger.log('Corte de ' + mes + ': ' + copia.getUrl());

  if (CONFIG.CORREOS_CORTE.length > 0) {
    copia.addViewers(CONFIG.CORREOS_CORTE);
    MailApp.sendEmail(CONFIG.CORREOS_CORTE.join(','), 'Conquer · Reporte Google Ads ' + mes,
      'Ya está el corte de Google Ads de ' + mes + '.\n\n' +
      'Ver en línea: ' + copia.getUrl() + '\n' +
      'Descargar en Excel: https://docs.google.com/spreadsheets/d/' + copia.getId() + '/export?format=xlsx');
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
    mesAnterior: anterior(claveMes(p[0], p[1])),
  };
}

function ahora() {
  return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HH:mm');
}

function anterior(mes) {
  const a = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  return m === 1 ? claveMes(a - 1, 12) : claveMes(a, m - 1);
}

function mesesEntre(desde, hasta) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(desde)) throw new Error('HISTORIAL_DESDE debe ser "aaaa-mm"');
  const salida = [];
  for (let m = hasta; m >= desde; m = anterior(m)) salida.unshift(m);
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
// Excel no admite estos signos ni más de 31 letras en el nombre de una pestaña.
function nombrePestana(plaza) { return plaza.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31).trim(); }
function llave(mes, cuenta) { return mes + '|' + cuenta; }
function comparar(a, b) { return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0; }
function soloDigitos(v) { return String(v).replace(/\D/g, ''); }
function normalizar(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}
function num(v) { const n = Number(v); return isNaN(n) ? 0 : n; }
function redondear(n) { return Math.round(n * 100) / 100; }
function dinero(micros) { return redondear(num(micros) / 1000000); }
