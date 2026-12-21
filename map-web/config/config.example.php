<?php
/**
 * MAP · Configuración del servidor
 * Copia este archivo como config.php y llena tus datos (config.php no se sube a git).
 */

// Base de datos (DreamHost: Panel > MySQL Databases)
define('DB_HOST', 'localhost');
define('DB_NAME', 'map_web');
define('DB_USER', 'map_user');
define('DB_PASS', 'cambia-esta-contraseña');

// URL pública, sin diagonal final
define('SITE_URL', 'https://aceleracionmap.com');

// 'produccion' oculta errores; 'desarrollo' los muestra
define('ENTORNO', 'produccion');

// Zona horaria del sitio
date_default_timezone_set('America/Mexico_City');
