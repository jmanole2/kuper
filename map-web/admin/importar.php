<?php
/**
 * Admin · importar empresas desde la hoja "MAP Web 2027 · Directorio de empresas sociales".
 * En Google Sheets: Archivo > Descargar > Valores separados por comas (.csv), pestaña Directorio.
 * Si la empresa ya existe (mismo nombre), se actualizan sus datos; logos y fotos se suben después en cada ficha.
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();

// Encabezado de la hoja (sin acentos, en minúsculas, por inicio) → columna de la tabla empresas
const MAPA_COLUMNAS = [
    'nombre de la empresa' => 'nombre', 'descripcion breve' => 'descripcion', 'generacion' => 'generacion',
    'estado' => 'estado', 'sector' => 'sector', 'ambito de impacto' => 'ambito', 'otros ambitos' => 'ambitos_otros',
    'reto' => 'reto', 'solucion' => 'solucion', 'personas o comunidades' => 'beneficiarios', 'dato de impacto' => 'evidencia',
    'fecha del dato' => 'evidencia_fecha', 'fuente del dato' => 'evidencia_fuente', 'trayectoria' => 'trayectoria',
    'video' => 'video', 'sitio web' => 'sitio', 'contacto' => 'contacto', 'autorizacion' => 'foto_autorizada',
    'estado de validacion' => '_validacion',
];

function normaliza(string $s): string
{
    return trim(strtr(mb_strtolower($s), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ñ' => 'n']));
}

$resultado = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();
    $f = $_FILES['csv'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK) {
        flash('error', 'Elige el archivo CSV.');
        redirigir('/admin/importar.php');
    }
    $h = fopen($f['tmp_name'], 'r');
    $primera = fgets($h);
    $sep = substr_count($primera, ';') > substr_count($primera, ',') ? ';' : ',';
    rewind($h);
    $enc = fgetcsv($h, 0, $sep);
    $enc[0] = preg_replace('/^\xEF\xBB\xBF/', '', $enc[0]); // BOM

    // Encabezado → columna (la clave más larga que coincida gana: "estado de validacion" antes que "estado")
    $claves = array_keys(MAPA_COLUMNAS);
    usort($claves, fn($a, $b) => strlen($b) - strlen($a));
    $idx = [];
    foreach ($enc as $i => $titulo) {
        $t = normaliza((string)$titulo);
        foreach ($claves as $k) {
            if (str_starts_with($t, $k)) { $idx[$i] = MAPA_COLUMNAS[$k]; break; }
        }
    }
    if (!in_array('nombre', $idx, true)) {
        flash('error', 'No encontré la columna «Nombre de la empresa». Revisa que sea la pestaña Directorio.');
        redirigir('/admin/importar.php');
    }

    $resultado = ['nuevas' => 0, 'actualizadas' => 0, 'omitidas' => 0];
    $publicar = !empty($_POST['publicar_validadas']);
    while (($row = fgetcsv($h, 0, $sep)) !== false) {
        $d = [];
        foreach ($idx as $i => $colum) $d[$colum] = trim((string)($row[$i] ?? ''));
        if (($d['nombre'] ?? '') === '' || str_starts_with(normaliza($d['nombre']), 'ejemplo')) { $resultado['omitidas']++; continue; }

        $d['generacion'] = preg_match('/\d+/', $d['generacion'] ?? '', $m) ? (int)$m[0] : null;
        $d['foto_autorizada'] = normaliza($d['foto_autorizada'] ?? '') === 'si' ? 1 : 0;
        if (isset($d['ambitos_otros'])) $d['ambitos_otros'] = implode(',', array_intersect(AMBITOS, array_map('trim', preg_split('/[,;\/]/', $d['ambitos_otros']))));
        if (isset($d['ambito']) && !in_array($d['ambito'], AMBITOS, true)) $d['ambito'] = '';
        if (isset($d['descripcion'])) $d['descripcion'] = mb_substr($d['descripcion'], 0, 255);
        $validacion = normaliza($d['_validacion'] ?? '');
        unset($d['_validacion']);

        $existe = fila('SELECT id FROM empresas WHERE nombre = ?', [$d['nombre']]);
        if ($existe) {
            $sets = implode(', ', array_map(fn($k) => "`$k` = ?", array_keys($d)));
            q("UPDATE empresas SET $sets WHERE id = ?", [...array_values($d), $existe['id']]);
            $resultado['actualizadas']++;
        } else {
            $base = slugify($d['nombre']);
            $slug = $base;
            for ($n = 2; valor('SELECT id FROM empresas WHERE slug = ?', [$slug]); $n++) $slug = $base . '-' . $n;
            $d['slug'] = $slug;
            $d['publicado'] = $publicar && in_array($validacion, ['validada nv', 'publicada'], true) ? 1 : 0;
            q('INSERT INTO empresas (`' . implode('`, `', array_keys($d)) . '`) VALUES (' . implode(',', array_fill(0, count($d), '?')) . ')', array_values($d));
            $resultado['nuevas']++;
        }
    }
    fclose($h);
    flash('ok', "Importación lista: {$resultado['nuevas']} nuevas, {$resultado['actualizadas']} actualizadas, {$resultado['omitidas']} filas omitidas.");
    redirigir('/admin/lista.php?c=empresas');
}

admin_inicio('Importar empresas', 'col-empresas');
?>
<p class="adm-ayuda"><a href="/admin/lista.php?c=empresas">← Empresas sociales</a></p>
<form method="post" enctype="multipart/form-data" class="adm-form adm-tarjeta">
    <?= csrf_campo() ?>
    <h2>Desde la hoja «Directorio de empresas sociales»</h2>
    <ol>
        <li>En Google Sheets, abre la pestaña <strong>Directorio</strong>.</li>
        <li><strong>Archivo › Descargar › Valores separados por comas (.csv)</strong>.</li>
        <li>Sube ese archivo aquí.</li>
    </ol>
    <p>Las empresas con el mismo nombre se actualizan; las nuevas entran como borrador. La fila de ejemplo se ignora. Logos y fotos se suben después en cada ficha.</p>
    <div class="campo"><label for="csv">Archivo CSV</label><input id="csv" type="file" name="csv" accept=".csv,text/csv" required></div>
    <div class="campo campo--check"><label><input type="checkbox" name="publicar_validadas" value="1"> Publicar de inmediato las nuevas con estado «Validada NV» o «Publicada»</label></div>
    <button class="adm-btn" type="submit">Importar</button>
</form>
<?php admin_fin();
