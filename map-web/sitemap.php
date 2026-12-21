<?php
/**
 * MAP · sitemap.xml dinámico (servido en /sitemap.xml por .htaccess).
 */
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';
header('Content-Type: application/xml; charset=utf-8');

$ultima = fn(string $pagina) => valor('SELECT MAX(actualizado) FROM contenidos WHERE pagina = ?', [$pagina]);
$urls = [];
foreach ($CONTENIDOS as $clave => $p) {
    if (empty($p['ruta'])) continue;
    $urls[] = ['loc' => $p['ruta'], 'mod' => $ultima($clave), 'pri' => $p['ruta'] === '/' ? '1.0' : ($p['ruta'] === '/convocatoria' ? '0.9' : '0.8')];
}
foreach (filas('SELECT slug, actualizado FROM empresas WHERE publicado = 1') as $r) {
    $urls[] = ['loc' => '/empresas-sociales/' . $r['slug'], 'mod' => $r['actualizado'], 'pri' => '0.6'];
}
foreach (filas('SELECT slug, actualizado FROM historias WHERE publicado = 1 AND NOT (tipo = "medios" AND enlace_externo <> "")') as $r) {
    $urls[] = ['loc' => '/historias/' . $r['slug'], 'mod' => $r['actualizado'], 'pri' => '0.6'];
}

echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($urls as $u) {
    echo "  <url><loc>" . e(url($u['loc'])) . "</loc>"
        . ($u['mod'] ? '<lastmod>' . date('Y-m-d', strtotime($u['mod'])) . '</lastmod>' : '')
        . "<priority>{$u['pri']}</priority></url>\n";
}
echo '</urlset>';
