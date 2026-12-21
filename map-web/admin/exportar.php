<?php
/**
 * Admin · exportar una colección o los mensajes a CSV (abre en Excel / Google Sheets).
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();

$c = (string)($_GET['c'] ?? '');
if ($c === 'mensajes') {
    $tipo = (string)($_GET['tipo'] ?? '');
    $rows = $tipo ? filas('SELECT * FROM mensajes WHERE tipo = ? ORDER BY creado DESC', [$tipo]) : filas('SELECT * FROM mensajes ORDER BY creado DESC');
    $cols = ['creado' => 'Fecha', 'tipo' => 'Tipo', 'nombre' => 'Nombre', 'organizacion' => 'Organización', 'email' => 'Correo', 'motivo' => 'Motivo', 'mensaje' => 'Mensaje', 'pagina' => 'Página'];
    $archivo = 'map-mensajes' . ($tipo ? '-' . $tipo : '');
} elseif (isset($COLECCIONES[$c])) {
    $rows = filas("SELECT * FROM `$c` ORDER BY " . $COLECCIONES[$c]['orden']);
    $cols = ['id' => 'ID'];
    foreach ($COLECCIONES[$c]['campos'] as $k => $d) $cols[$k] = $d[0];
    $cols['publicado'] = 'Publicado';
    $archivo = 'map-' . $c;
} else {
    redirigir('/admin/');
}

header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename="' . $archivo . '-' . date('Y-m-d') . '.csv"');
$out = fopen('php://output', 'w');
fwrite($out, "\xEF\xBB\xBF"); // BOM para que Excel lea acentos
fputcsv($out, array_values($cols));
foreach ($rows as $r) {
    $linea = [];
    foreach (array_keys($cols) as $k) {
        $v = (string)($r[$k] ?? '');
        if (preg_match('/^[=+\-@]/', $v)) $v = "'" . $v; // evita fórmulas inyectadas
        $linea[] = $v;
    }
    fputcsv($out, $linea);
}
fclose($out);
