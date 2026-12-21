<?php
/**
 * MAP · robots.txt dinámico (servido en /robots.txt por .htaccess).
 * En ENTORNO 'desarrollo' bloquea todo para que Google no indexe el sitio de pruebas.
 */
require_once __DIR__ . '/config/config.php';
header('Content-Type: text/plain; charset=utf-8');

if (ENTORNO !== 'produccion') {
    echo "User-agent: *\nDisallow: /\n";
    exit;
}
echo "User-agent: *\n";
echo "Disallow: /admin/\n";
echo "Disallow: /api/\n";
echo "Disallow: /config/\n";
echo "Disallow: /modules/\n";
echo "Disallow: /*?*q=\n";
echo "\nSitemap: " . rtrim(SITE_URL, '/') . "/sitemap.xml\n";
