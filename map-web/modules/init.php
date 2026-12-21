<?php
/**
 * MAP · Arranque común: configuración, sesión, base de datos y funciones.
 * Todas las páginas lo cargan primero:
 *   require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';
 */

if (defined('MAP_INIT')) return;
define('MAP_INIT', true);
define('ROOT', dirname(__DIR__));

$cfg = ROOT . '/config/config.php';
if (!is_file($cfg)) {
    http_response_code(500);
    exit('Falta config/config.php. Copia config/config.example.php y llena los datos.');
}
require_once $cfg;

if (ENTORNO === 'desarrollo') {
    ini_set('display_errors', '1');
    error_reporting(E_ALL);
} else {
    ini_set('display_errors', '0');
}

mb_internal_encoding('UTF-8');
header('Content-Type: text/html; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

if (session_status() === PHP_SESSION_NONE) {
    session_name('mapsid');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

require_once ROOT . '/modules/db.php';
require_once ROOT . '/modules/funciones.php';
require_once ROOT . '/config/contenidos.php';
require_once ROOT . '/config/colecciones.php';
require_once ROOT . '/modules/componentes.php';
