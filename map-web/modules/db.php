<?php
/**
 * MAP · Conexión PDO (MySQL / MariaDB) con consultas preparadas.
 */

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    try {
        $pdo = new PDO(
            'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
            DB_USER,
            DB_PASS,
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]
        );
    } catch (PDOException $e) {
        error_log('MAP DB: ' . $e->getMessage());
        http_response_code(503);
        exit(ENTORNO === 'desarrollo' ? 'Error de base de datos: ' . $e->getMessage() : 'Sitio en mantenimiento. Intenta en unos minutos.');
    }
    return $pdo;
}

/** Ejecuta una consulta preparada y devuelve el statement. */
function q(string $sql, array $params = []): PDOStatement
{
    try {
        $st = db()->prepare($sql);
        $st->execute($params);
    } catch (PDOException $e) {
        // 42S02 = tabla inexistente: la base está conectada pero aún no se instaló el esquema.
        if ($e->getCode() === '42S02' && !tablas_instaladas()) falta_instalar();
        throw $e;
    }
    return $st;
}

/** ¿Existe el esquema del sitio en la base? */
function tablas_instaladas(): bool
{
    return (bool)db()->query("SHOW TABLES LIKE 'usuarios'")->fetchColumn();
}

/** Base vacía: el admin va al instalador; el sitio público muestra mantenimiento. */
function falta_instalar(): never
{
    if (str_starts_with($_SERVER['SCRIPT_NAME'] ?? '', '/admin/')) {
        header('Location: /admin/instalar.php', true, 302);
        exit;
    }
    http_response_code(503);
    header('Retry-After: 600');
    exit(ENTORNO === 'desarrollo'
        ? 'La base de datos está vacía. Entra a /admin/instalar.php para crear las tablas.'
        : 'Sitio en mantenimiento. Intenta en unos minutos.');
}

function fila(string $sql, array $params = []): ?array
{
    $r = q($sql, $params)->fetch();
    return $r ?: null;
}

function filas(string $sql, array $params = []): array
{
    return q($sql, $params)->fetchAll();
}

function valor(string $sql, array $params = [])
{
    $r = q($sql, $params)->fetchColumn();
    return $r === false ? null : $r;
}
