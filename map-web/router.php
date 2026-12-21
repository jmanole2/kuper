<?php
/**
 * Solo para desarrollo local: imita las reglas de .htaccess con el servidor integrado de PHP.
 *   php -S localhost:8000 router.php
 * En DreamHost (Apache) no se usa.
 */
$ruta = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$raiz = __DIR__;

if (preg_match('#^/(config|modules|sql)(/|$)#', $ruta)) { http_response_code(403); exit('Prohibido'); }
if ($ruta !== '/' && is_file($raiz . $ruta) && !str_ends_with($ruta, '.php')) return false; // estáticos

$mapa = [
    '#^/$#' => 'index.php',
    '#^/sitemap\.xml$#' => 'sitemap.php',
    '#^/robots\.txt$#' => 'robots.php',
    '#^/empresas-sociales/([a-z0-9-]+)$#' => 'empresa.php?slug=$1',
    '#^/historias/([a-z0-9-]+)$#' => 'historia.php?slug=$1',
    '#^/([a-z0-9-]+)$#' => '$1.php',
];
foreach ($mapa as $re => $destino) {
    if (preg_match($re, $ruta, $m)) {
        $destino = preg_replace_callback('/\$(\d)/', fn($x) => $m[$x[1]], $destino);
        [$archivo, $qs] = array_pad(explode('?', $destino, 2), 2, '');
        if (!is_file($raiz . '/' . $archivo)) break;
        if ($qs) { parse_str($qs, $extra); $_GET = array_merge($_GET, $extra); }
        $_SERVER['SCRIPT_NAME'] = '/' . $archivo;
        chdir($raiz);
        require $raiz . '/' . $archivo;
        return true;
    }
}
if (is_file($raiz . $ruta)) { chdir(dirname($raiz . $ruta)); require $raiz . $ruta; return true; }
if (is_dir($raiz . $ruta) && is_file($raiz . rtrim($ruta, '/') . '/index.php')) { require $raiz . rtrim($ruta, '/') . '/index.php'; return true; }
http_response_code(404);
require $raiz . '/404.php';
