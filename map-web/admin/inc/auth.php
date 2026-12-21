<?php
/**
 * MAP Admin · sesión, permisos y layout.
 */
require_once dirname(__DIR__, 2) . '/modules/init.php';

header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: SAMEORIGIN');
header('Cache-Control: no-store');

const SESION_MAX_MIN = 120;

function usuario(): ?array
{
    static $u = false;
    if ($u !== false) return $u;
    $u = null;
    if (!empty($_SESSION['uid'])) {
        if (time() - ($_SESSION['ultimo_mov'] ?? 0) > SESION_MAX_MIN * 60) {
            cerrar_sesion();
            return null;
        }
        $_SESSION['ultimo_mov'] = time();
        $u = fila('SELECT id, nombre, email, rol FROM usuarios WHERE id = ? AND activo = 1', [$_SESSION['uid']]);
    }
    return $u;
}

function requiere_login(): array
{
    $u = usuario();
    if (!$u) redirigir('/admin/login.php?volver=' . urlencode($_SERVER['REQUEST_URI'] ?? '/admin/'));
    return $u;
}

function requiere_admin(): array
{
    $u = requiere_login();
    if ($u['rol'] !== 'admin') {
        http_response_code(403);
        admin_inicio('Sin permiso');
        echo '<p class="aviso aviso--error">Esta sección es solo para administradores.</p>';
        admin_fin();
        exit;
    }
    return $u;
}

function cerrar_sesion(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
}

/** Mensaje flash para la siguiente vista. */
function flash(string $tipo = '', string $msg = ''): ?array
{
    if ($msg !== '') { $_SESSION['flash'] = [$tipo, $msg]; return null; }
    $f = $_SESSION['flash'] ?? null;
    unset($_SESSION['flash']);
    return $f;
}

/** Corta la petición si el CSRF no es válido. */
function verificar_post(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !csrf_ok()) {
        http_response_code(400);
        exit('Solicitud no válida. Regresa y recarga la página.');
    }
}

function admin_inicio(string $titulo, string $activo = ''): void
{
    global $CONTENIDOS, $COLECCIONES;
    $u = usuario();
    $noLeidos = $u ? (int)valor('SELECT COUNT(*) FROM mensajes WHERE leido = 0 AND tipo IN ("contacto","alianza")') : 0;
    $cv = $u ? estado_convocatoria() : '';
    $v = fn(string $f) => $f . '?v=' . (@filemtime(ROOT . $f) ?: '1');
    ?>
<!DOCTYPE html>
<html lang="es-MX">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title><?= e($titulo) ?> · Admin MAP</title>
    <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Exo+2:wght@700..900&family=Raleway:wght@400..800&display=swap">
    <link rel="stylesheet" href="<?= $v('/admin/assets/admin.css') ?>">
    <script src="<?= $v('/admin/assets/admin.js') ?>" defer></script>
</head>
<body class="adm">
<?php if ($u): ?>
<aside class="adm-lado" id="adm-lado">
    <a class="adm-marca" href="/admin/">MAP <span>admin</span></a>
    <nav>
        <a href="/admin/"<?= $activo === 'inicio' ? ' aria-current="page"' : '' ?>>Escritorio</a>
        <a href="/admin/convocatoria.php"<?= $activo === 'convocatoria' ? ' aria-current="page"' : '' ?>>Convocatoria <span class="badge badge--<?= e($cv) ?>"><?= e(ESTADOS_CONVOCATORIA[$cv] ?? '') ?></span></a>
        <p class="adm-grupo">Páginas</p>
        <?php foreach ($CONTENIDOS as $k => $p): ?>
            <a href="/admin/paginas.php?p=<?= e($k) ?>"<?= $activo === 'pag-' . $k ? ' aria-current="page"' : '' ?>><?= e($p['titulo']) ?></a>
        <?php endforeach; ?>
        <p class="adm-grupo">Contenido</p>
        <?php foreach ($COLECCIONES as $k => $col): ?>
            <a href="/admin/lista.php?c=<?= e($k) ?>"<?= $activo === 'col-' . $k ? ' aria-current="page"' : '' ?>><?= e($col['titulo']) ?></a>
        <?php endforeach; ?>
        <p class="adm-grupo">Sitio</p>
        <a href="/admin/mensajes.php"<?= $activo === 'mensajes' ? ' aria-current="page"' : '' ?>>Mensajes<?= $noLeidos ? ' <span class="badge badge--rosa">' . $noLeidos . '</span>' : '' ?></a>
        <?php if ($u['rol'] === 'admin'): ?>
            <a href="/admin/ajustes.php"<?= $activo === 'ajustes' ? ' aria-current="page"' : '' ?>>Ajustes y SEO</a>
            <a href="/admin/usuarios.php"<?= $activo === 'usuarios' ? ' aria-current="page"' : '' ?>>Usuarios</a>
        <?php endif; ?>
    </nav>
    <div class="adm-usuario">
        <span><?= e($u['nombre']) ?></span>
        <a href="/admin/usuarios.php?yo=1">Mi contraseña</a> · <a href="/admin/logout.php">Salir</a>
    </div>
</aside>
<?php endif; ?>
<main class="adm-main">
    <?php if ($u): ?>
    <header class="adm-top">
        <button type="button" class="adm-menu" aria-controls="adm-lado" aria-expanded="false">Menú</button>
        <h1><?= e($titulo) ?></h1>
        <a class="adm-btn adm-btn--borde" href="/" target="_blank" rel="noopener">Ver sitio ↗</a>
    </header>
    <?php endif; ?>
    <?php if ($f = flash()): ?><p class="aviso aviso--<?= e($f[0]) ?>" role="status"><?= e($f[1]) ?></p><?php endif; ?>
<?php
}

function admin_fin(): void
{
    echo "\n</main>\n</body>\n</html>";
}

/* ---------- Campos de formulario del admin ---------- */

/**
 * Pinta un campo según su tipo.
 * $nombre: name del input · $valor: valor actual · $def: [etiqueta, tipo, (default), opciones]
 */
function campo_admin(string $nombre, $valor, string $etiqueta, string $tipo, array $op = [], string $idBase = ''): string
{
    $id = 'f_' . preg_replace('/[^a-z0-9_]/i', '_', $idBase ?: $nombre);
    $req = !empty($op['requerido']) ? ' required' : '';
    $max = !empty($op['max']) ? ' maxlength="' . (int)$op['max'] . '" data-contador' : '';
    $ayuda = !empty($op['ayuda']) ? '<small>' . e($op['ayuda']) . '</small>' : '';
    $valor = is_array($valor) ? implode(',', $valor) : (string)($valor ?? '');
    $lab = '<label for="' . $id . '">' . e($etiqueta) . ($req ? ' *' : '') . '</label>';

    switch ($tipo) {
        case 'textarea':
            $filas = $op['alto'] ?? max(3, min(10, (int)ceil(mb_strlen($valor) / 90)));
            return '<div class="campo">' . $lab . '<textarea id="' . $id . '" name="' . e($nombre) . '" rows="' . (int)$filas . '"' . $req . $max . '>' . e($valor) . '</textarea>' . $ayuda . '</div>';

        case 'image':
        case 'file':
            $acepta = $tipo === 'image' ? 'image/jpeg,image/png,image/webp,image/svg+xml,image/gif' : 'application/pdf,image/*';
            $prev = '';
            if ($valor !== '') {
                $prev = $tipo === 'image'
                    ? '<img src="' . e(media($valor)) . '" alt="" class="campo__prev">'
                    : '<a href="' . e(media($valor)) . '" target="_blank" rel="noopener">' . e(basename($valor)) . '</a>';
                $prev .= '<label class="campo__quitar"><input type="checkbox" name="quitar[' . md5($nombre) . ']" value="1"> Quitar</label>';
            }
            $fileName = $op['file_name'] ?? ('archivo_' . $nombre);
            return '<div class="campo campo--archivo">' . $lab . '<div class="campo__archivo">' . $prev
                . '<input type="hidden" name="' . e($nombre) . '" value="' . e($valor) . '">'
                . '<input id="' . $id . '" type="file" name="' . e($fileName) . '" accept="' . $acepta . '"></div>'
                . '<small>' . ($tipo === 'image' ? 'JPG, PNG, WebP o SVG · máx. 8 MB. Para fotos, mejor WebP o JPG de 1600–2000 px.' : 'PDF · máx. 8 MB.') . '</small></div>';

        case 'bool':
            return '<div class="campo campo--check"><input type="hidden" name="' . e($nombre) . '" value="0"><label><input id="' . $id . '" type="checkbox" name="' . e($nombre) . '" value="1"' . ($valor === '1' ? ' checked' : '') . '> ' . e($etiqueta) . '</label></div>';

        case 'select':
            $opciones = $op['opciones'] ?? [];
            $asoc = array_keys($opciones) !== range(0, count($opciones) - 1);
            $html = '<select id="' . $id . '" name="' . e($nombre) . '"' . $req . '><option value="">—</option>';
            foreach ($opciones as $k => $t) {
                $val = $asoc ? $k : $t;
                $html .= '<option value="' . e($val) . '"' . ((string)$val === $valor ? ' selected' : '') . '>' . e($t) . '</option>';
            }
            return '<div class="campo">' . $lab . $html . '</select>' . $ayuda . '</div>';

        case 'checks':
            $sel = array_filter(explode(',', $valor));
            $html = '<fieldset class="campo campo--checks"><legend>' . e($etiqueta) . '</legend><input type="hidden" name="' . e($nombre) . '[]" value="">';
            foreach ($op['opciones'] ?? [] as $t) {
                $html .= '<label><input type="checkbox" name="' . e($nombre) . '[]" value="' . e($t) . '"' . (in_array($t, $sel, true) ? ' checked' : '') . '> ' . e($t) . '</label>';
            }
            return $html . '</fieldset>';

        case 'number':
            $mm = (isset($op['min']) ? ' min="' . (int)$op['min'] . '"' : '') . (isset($op['max']) ? ' max="' . (int)$op['max'] . '"' : '');
            return '<div class="campo campo--corto">' . $lab . '<input id="' . $id . '" type="number" name="' . e($nombre) . '" value="' . e($valor) . '"' . $mm . $req . '>' . $ayuda . '</div>';

        case 'date':
            return '<div class="campo campo--corto">' . $lab . '<input id="' . $id . '" type="date" name="' . e($nombre) . '" value="' . e($valor) . '"' . $req . '>' . $ayuda . '</div>';

        case 'url':
        case 'email':
            return '<div class="campo">' . $lab . '<input id="' . $id . '" type="' . ($tipo === 'url' ? 'text' : 'email') . '" inputmode="' . ($tipo === 'url' ? 'url' : 'email') . '" name="' . e($nombre) . '" value="' . e($valor) . '"' . $req . ' placeholder="' . ($tipo === 'url' ? 'https://…' : 'nombre@dominio.com') . '">' . $ayuda . '</div>';

        case 'empresa':
            $html = '<select id="' . $id . '" name="' . e($nombre) . '"><option value="">— Ninguna —</option>';
            foreach (filas('SELECT id, nombre FROM empresas ORDER BY nombre') as $emp) {
                $html .= '<option value="' . (int)$emp['id'] . '"' . ((string)$emp['id'] === $valor ? ' selected' : '') . '>' . e($emp['nombre']) . '</option>';
            }
            return '<div class="campo">' . $lab . $html . '</select></div>';

        default: // text, slug
            return '<div class="campo">' . $lab . '<input id="' . $id . '" type="text" name="' . e($nombre) . '" value="' . e($valor) . '"' . $req . $max . '>' . $ayuda . '</div>';
    }
}

/**
 * Procesa el valor enviado de un campo de imagen/archivo:
 * conserva el actual, lo reemplaza si se subió otro o lo vacía si se marcó "Quitar".
 */
function valor_archivo(string $nombre, string $actual, string $tipo, ?array $subida): string
{
    if (!empty($_POST['quitar'][md5($nombre)])) $actual = '';
    $permitidos = $tipo === 'image' ? ['jpg', 'png', 'webp', 'svg', 'gif'] : ['pdf', 'jpg', 'png', 'webp'];
    $nuevo = guardar_subida($subida, $permitidos);
    return $nuevo ?? $actual;
}
