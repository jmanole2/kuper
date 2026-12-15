<?php
// Admin panel: one file, pages chosen with ?p=
declare(strict_types=1);
require __DIR__ . '/../includes/bootstrap.php';

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'");

$p = (string)($_GET['p'] ?? 'inicio');
$flash = $_SESSION['flash'] ?? null; unset($_SESSION['flash']);
function flash(string $msg, string $kind = 'ok'): void { $_SESSION['flash'] = [$kind, $msg]; }
function go(string $qs): never { header('Location: ./' . ($qs !== '' ? '?' . $qs : '')); exit; }
function post(string $k): string { return is_string($_POST[$k] ?? null) ? trim($_POST[$k]) : ''; }

$hasUsers = (int)db()->query('SELECT COUNT(*) FROM users')->fetchColumn() > 0;

// ---------- auth actions ----------
if ($_SERVER['REQUEST_METHOD'] === 'POST' && in_array($p, ['setup', 'login'], true)) {
    if (!csrf_ok()) { flash('La página caducó, inténtalo de nuevo.', 'err'); go("p=$p"); }
    if ($p === 'setup' && !$hasUsers) {
        $u = post('usuario'); $pw = (string)($_POST['clave'] ?? '');
        if ($u === '' || mb_strlen($pw) < 10) { flash('Escribe un usuario y una contraseña de al menos 10 caracteres.', 'err'); go('p=setup'); }
        if ($pw !== (string)($_POST['clave2'] ?? '')) { flash('Las contraseñas no coinciden.', 'err'); go('p=setup'); }
        db()->prepare('INSERT INTO users (username, pass_hash) VALUES (?, ?)')->execute([$u, password_hash($pw, PASSWORD_DEFAULT)]);
        flash('Cuenta creada. Ya puedes entrar.'); go('p=login');
    }
    if ($p === 'login') {
        if (!rate_ok('login', 8, 900)) { flash('Demasiados intentos. Espera 15 minutos.', 'err'); go('p=login'); }
        $st = db()->prepare('SELECT * FROM users WHERE username = ?'); $st->execute([post('usuario')]);
        $user = $st->fetch();
        if ($user && password_verify((string)($_POST['clave'] ?? ''), $user['pass_hash'])) {
            session_regenerate_id(true);
            $_SESSION['uid'] = (int)$user['id']; $_SESSION['uname'] = $user['username'];
            go('');
        }
        flash('Usuario o contraseña incorrectos.', 'err'); go('p=login');
    }
}
if ($p === 'salir') { $_SESSION = []; session_regenerate_id(true); go('p=login'); }
if (!$hasUsers && $p !== 'setup') go('p=setup');
if ($hasUsers && $p === 'setup') go('p=login');
if ($hasUsers && !is_admin() && $p !== 'login') go('p=login');

// ---------- data actions (logged in) ----------
if (is_admin() && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!csrf_ok()) { flash('La página caducó, inténtalo de nuevo.', 'err'); go(http_build_query($_GET)); }
    try {
        $act = post('accion');
        if ($act === 'textos') {
            $sec = post('seccion');
            if (!isset(CONTENT_SCHEMA[$sec])) throw new RuntimeException('Sección desconocida.');
            $up = db()->prepare('INSERT INTO content (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
            foreach (CONTENT_SCHEMA[$sec]['fields'] as $k => $f) {
                $key = "$sec.$k";
                if ($f['type'] === 'image' || $f['type'] === 'video') {
                    if (!empty($_POST["quitar_$k"])) { delete_upload(c($key)); $up->execute([$key, '']); }
                    $file = $_FILES[$k] ?? ['error' => UPLOAD_ERR_NO_FILE];
                    $new = $f['type'] === 'video' ? save_video($file) : save_upload($file);
                    if ($new !== '') { delete_upload(c($key)); $up->execute([$key, $new]); }
                    continue;
                }
                $v = $f['type'] === 'checkbox' ? (isset($_POST[$k]) ? '1' : '0') : str_replace("\r\n", "\n", (string)($_POST[$k] ?? ''));
                if ($f['type'] === 'email' && $v !== '' && !filter_var($v, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('El correo no es válido.');
                if ($f['type'] === 'date' && $v !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) throw new RuntimeException('Fecha no válida.');
                if ($f['type'] === 'number' && $v !== '' && !is_numeric($v)) throw new RuntimeException('"' . $f['label'] . '" debe ser un número.');
                if ($f['type'] === 'url' && ($v = trim($v)) !== '') { if (!preg_match('~^https?://~i', $v)) $v = 'https://' . $v; if (!filter_var($v, FILTER_VALIDATE_URL)) throw new RuntimeException('El enlace no es válido.'); }
                $up->execute([$key, clip($v, 20000)]);
            }
            flash('Cambios guardados. Ya se ven en el sitio.'); go('p=textos&s=' . urlencode($sec));
        }
        if ($act === 'item_guardar' || $act === 'item_borrar' || $act === 'item_mover' || $act === 'item_visible') {
            $type = post('tipo');
            if (!isset(LIST_SCHEMA[$type])) throw new RuntimeException('Lista desconocida.');
            $id = (int)post('id');
            $cur = null;
            if ($id) { $st = db()->prepare('SELECT * FROM items WHERE id = ? AND type = ?'); $st->execute([$id, $type]); $cur = $st->fetch() ?: null; if (!$cur) throw new RuntimeException('No se encontró.'); }
            if ($act === 'item_borrar' && $cur) {
                delete_upload($cur['image']);
                db()->prepare('DELETE FROM items WHERE id = ?')->execute([$id]);
                flash('Eliminado.'); go("p=lista&t=$type");
            }
            if ($act === 'item_visible' && $cur) {
                db()->prepare('UPDATE items SET visible = 1 - visible WHERE id = ?')->execute([$id]);
                go("p=lista&t=$type");
            }
            if ($act === 'item_mover' && $cur) {
                $rows = items($type, false); $ids = array_column($rows, 'id'); $i = array_search($id, $ids);
                $j = $i + (post('dir') === 'up' ? -1 : 1);
                if ($i !== false && isset($ids[$j])) { [$ids[$i], $ids[$j]] = [$ids[$j], $ids[$i]]; }
                $u = db()->prepare('UPDATE items SET sort = ? WHERE id = ?');
                foreach ($ids as $n => $iid) $u->execute([$n, $iid]);
                go("p=lista&t=$type");
            }
            if ($act === 'item_guardar') {
                $row = ['title' => '', 'subtitle' => '', 'body' => '', 'date' => '', 'place' => '', 'url' => '', 'status' => '', 'image' => $cur['image'] ?? ''];
                foreach (LIST_SCHEMA[$type]['fields'] as $k => $f) {
                    if ($f['type'] === 'image') {
                        if (!empty($_POST['quitar_image'])) { delete_upload($row['image']); $row['image'] = ''; }
                        $new = save_upload($_FILES['image'] ?? ['error' => UPLOAD_ERR_NO_FILE]);
                        if ($new !== '') { delete_upload($row['image']); $row['image'] = $new; }
                        continue;
                    }
                    $v = str_replace("\r\n", "\n", post($k));
                    if (!empty($f['required']) && $v === '') throw new RuntimeException('Falta: ' . $f['label']);
                    if ($f['type'] === 'url' && $v !== '') { if (!preg_match('~^https?://~i', $v)) $v = 'https://' . $v; if (!filter_var($v, FILTER_VALIDATE_URL)) throw new RuntimeException('El enlace no es válido.'); }
                    if ($f['type'] === 'date' && $v !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) throw new RuntimeException('Fecha no válida.');
                    if ($f['type'] === 'select' && !isset($f['options'][$v])) $v = (string)array_key_first($f['options']);
                    $row[$k] = clip($v, 5000);
                }
                if ($cur) {
                    db()->prepare('UPDATE items SET title=?, subtitle=?, body=?, date=?, place=?, url=?, status=?, image=? WHERE id=?')
                        ->execute([$row['title'], $row['subtitle'], $row['body'], $row['date'], $row['place'], $row['url'], $row['status'], $row['image'], $id]);
                } else {
                    $sort = (int)db()->query('SELECT COALESCE(MAX(sort), -1) + 1 FROM items WHERE type = ' . db()->quote($type))->fetchColumn();
                    db()->prepare('INSERT INTO items (type, title, subtitle, body, date, place, url, status, image, sort) VALUES (?,?,?,?,?,?,?,?,?,?)')
                        ->execute([$type, $row['title'], $row['subtitle'], $row['body'], $row['date'], $row['place'], $row['url'], $row['status'], $row['image'], $sort]);
                }
                flash('Guardado. Ya se ve en el sitio.'); go("p=lista&t=$type");
            }
        }
        if ($act === 'registro_borrar') {
            $st = db()->prepare('SELECT adjunto FROM registros WHERE id = ?'); $st->execute([(int)post('id')]);
            if (($adj = (string)$st->fetchColumn()) !== '' && is_file(ATTACH_DIR . '/' . basename($adj))) @unlink(ATTACH_DIR . '/' . basename($adj));
            db()->prepare('DELETE FROM registros WHERE id = ?')->execute([(int)post('id')]);
            flash('Registro eliminado.'); go('p=registros&t=' . reg_type(post('tipo')));
        }
        if ($act === 'clave') {
            $st = db()->prepare('SELECT pass_hash FROM users WHERE id = ?'); $st->execute([$_SESSION['uid']]);
            if (!password_verify((string)($_POST['actual'] ?? ''), (string)$st->fetchColumn())) throw new RuntimeException('La contraseña actual no es correcta.');
            $new = (string)($_POST['nueva'] ?? '');
            if (mb_strlen($new) < 10) throw new RuntimeException('La nueva contraseña debe tener al menos 10 caracteres.');
            if ($new !== (string)($_POST['nueva2'] ?? '')) throw new RuntimeException('Las contraseñas no coinciden.');
            db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $_SESSION['uid']]);
            flash('Contraseña actualizada.'); go('p=cuenta');
        }
    } catch (RuntimeException $ex) {
        flash($ex->getMessage(), 'err'); go(http_build_query($_GET));
    }
}

// CSV export (opens in Excel; BOM so accents show correctly)
if (is_admin() && $p === 'csv') {
    $t = reg_type($_GET['t'] ?? null);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . ['promo' => 'registros-promocion', 'contacto' => 'mensajes-contacto', 'boletin' => 'suscriptores-boletin', 'calculadora' => 'calculadora'][$t] . '-' . date('Y-m-d') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    $cols = ['created_at' => 'Fecha', 'nombre' => 'Nombre', 'empresa' => 'Empresa', 'puesto' => 'Puesto', 'correo' => 'Correo', 'telefono' => 'Teléfono', 'producto' => 'Producto', 'pais' => 'País destino', 'motivo' => 'Motivo', 'mensaje' => 'Mensaje'];
    if ($t === 'boletin') $cols = ['created_at' => 'Fecha', 'correo' => 'Correo'];
    if ($t === 'promo') $cols = ['created_at' => 'Fecha', 'nombre' => 'Nombre', 'empresa' => 'Empresa', 'correo' => 'Correo', 'telefono' => 'Teléfono', 'producto' => 'Producto', 'pais' => 'País destino', 'web' => 'Página web', 'propietario' => 'Propietario de la marca', 'adjunto' => 'Imagen'];
    if ($t === 'calculadora') $cols = ['created_at' => 'Fecha', 'producto' => 'Descripción del producto', 'pais' => 'Origen', 'motivo' => 'Término de venta', 'mensaje' => 'Datos y cálculo', 'nombre' => 'Nombre', 'correo' => 'Correo'];
    fputcsv($out, array_values($cols));
    $st = db()->prepare('SELECT * FROM registros WHERE tipo = ? ORDER BY id DESC'); $st->execute([$t]);
    foreach ($st as $r) fputcsv($out, array_map(fn($k) => preg_replace('/^([=+\-@])/', "'$1", (string)$r[$k]), array_keys($cols)));
    exit;
}

// product photo sent with the promotion form (stored outside the public folders)
if (is_admin() && $p === 'adjunto') {
    $st = db()->prepare('SELECT adjunto FROM registros WHERE id = ?'); $st->execute([(int)($_GET['id'] ?? 0)]);
    $file = ATTACH_DIR . '/' . basename((string)$st->fetchColumn());
    if (!is_file($file)) { http_response_code(404); exit('No encontrado'); }
    header('Content-Type: ' . ((new finfo(FILEINFO_MIME_TYPE))->file($file) ?: 'application/octet-stream'));
    header('Content-Disposition: inline; filename="' . basename($file) . '"');
    header('Content-Length: ' . filesize($file));
    readfile($file); exit;
}

// ---------- views ----------
function field_input(string $name, array $f, string $value): string
{
    $id = 'f_' . $name; $req = !empty($f['required']) ? ' required' : '';
    $label = '<label for="' . e($id) . '">' . e($f['label']) . (!empty($f['required']) ? ' *' : '') . '</label>';
    switch ($f['type']) {
        case 'textarea': return $label . '<textarea id="' . e($id) . '" name="' . e($name) . '" rows="4"' . $req . '>' . e($value) . '</textarea>';
        case 'lines': return $label . '<textarea id="' . e($id) . '" name="' . e($name) . '" rows="5">' . e($value) . '</textarea><small>Escribe una opción por línea.</small>';
        case 'select':
            $o = '';
            foreach ($f['options'] as $ov => $ol) $o .= '<option value="' . e((string)$ov) . '"' . ((string)$ov === $value ? ' selected' : '') . '>' . e($ol) . '</option>';
            return $label . '<select id="' . e($id) . '" name="' . e($name) . '">' . $o . '</select>';
        case 'checkbox': return '<label class="chk"><input type="checkbox" name="' . e($name) . '" value="1"' . ($value === '1' ? ' checked' : '') . '> ' . e($f['label']) . '</label>';
        case 'video':
            $prev = $value !== '' ? '<div class="prev"><video src="../' . e(upload_src($value)) . '" muted playsinline controls preload="metadata"></video><label class="chk"><input type="checkbox" name="quitar_' . e($name) . '" value="1"> Quitar video (vuelve al incluido)</label></div>' : '';
            return $label . $prev . '<input id="' . e($id) . '" type="file" name="' . e($name) . '" accept="video/mp4,video/webm"><small>MP4 (H.264) o WEBM, sin sonido, máximo 40 MB y lo más ligero posible (ideal 5–15 MB, 15–30 s). Si el hosting no deja subir tanto, súbelo por FTP reemplazando <code>video/hero.mp4</code>.</small>';
        case 'image':
            $prev = $value !== '' ? '<div class="prev"><img src="../' . e(upload_src($value)) . '" alt=""><label class="chk"><input type="checkbox" name="quitar_' . e($name) . '" value="1"> Quitar imagen</label></div>' : '';
            return $label . $prev . '<input id="' . e($id) . '" type="file" name="' . e($name) . '" accept="image/jpeg,image/png,image/webp,image/gif"><small>JPG, PNG, WEBP o GIF, máximo 4 MB.</small>';
        default:
            // url stays a text box: people type "misitio.com" and the server adds https://
            $type = ['date' => 'date', 'number' => 'number', 'email' => 'email'][$f['type']] ?? 'text';
            $extra = $f['type'] === 'url' ? ' inputmode="url" placeholder="https://"' : ($type === 'number' ? ' step="any"' : '');
            return $label . '<input id="' . e($id) . '" type="' . $type . '" name="' . e($name) . '" value="' . e($value) . '"' . $extra . $req . '>';
    }
}
function reg_type(?string $t): string { return in_array($t, ['promo', 'contacto', 'boletin', 'calculadora'], true) ? $t : 'promo'; }
function count_reg(string $t): int { $st = db()->prepare('SELECT COUNT(*) FROM registros WHERE tipo = ?'); $st->execute([$t]); return (int)$st->fetchColumn(); }

$title = ['inicio' => 'Inicio', 'textos' => 'Textos', 'lista' => 'Listas', 'registros' => 'Registros', 'cuenta' => 'Mi cuenta', 'login' => 'Entrar', 'setup' => 'Crear cuenta'][$p] ?? 'Panel';
?><!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title><?= e($title) ?> · Panel <?= e(c('site.nombre')) ?></title>
<link rel="stylesheet" href="admin.css?v=<?= filemtime(__DIR__ . '/admin.css') ?>">
</head>
<body>
<?php if (!is_admin()): ?>
<main class="auth">
  <form method="post" class="card">
    <h1><?= $p === 'setup' ? 'Crea tu cuenta de administrador' : 'Panel de administración' ?></h1>
    <?php if ($p === 'setup'): ?><p class="muted">Es la primera vez que entras. Elige un usuario y una contraseña (mínimo 10 caracteres). Solo se puede hacer una vez.</p><?php endif; ?>
    <?php if ($flash): ?><p class="flash <?= e($flash[0]) ?>"><?= e($flash[1]) ?></p><?php endif; ?>
    <?= csrf_field() ?>
    <label for="u">Usuario</label><input id="u" name="usuario" autocomplete="username" required>
    <label for="c">Contraseña</label><input id="c" type="password" name="clave" autocomplete="<?= $p === 'setup' ? 'new-password' : 'current-password' ?>" required>
    <?php if ($p === 'setup'): ?><label for="c2">Repite la contraseña</label><input id="c2" type="password" name="clave2" autocomplete="new-password" required><?php endif; ?>
    <button class="btn"><?= $p === 'setup' ? 'Crear cuenta' : 'Entrar' ?></button>
  </form>
</main>
<?php else: ?>
<div class="layout">
  <aside class="side">
    <a class="brand" href="./">Panel · <?= e(c('site.nombre')) ?></a>
    <nav>
      <a href="./" class="<?= $p === 'inicio' ? 'on' : '' ?>">Inicio</a>
      <p class="grp">Listas</p>
      <?php foreach (LIST_SCHEMA as $t => $def): ?><a href="?p=lista&amp;t=<?= e($t) ?>" class="<?= $p === 'lista' && ($_GET['t'] ?? '') === $t ? 'on' : '' ?>"><?= e($def['label']) ?></a><?php endforeach; ?>
      <p class="grp">Registros</p>
      <?php foreach (['promo' => 'Promoción', 'contacto' => 'Mensajes de contacto', 'boletin' => 'Suscriptores boletín', 'calculadora' => 'Cálculos de importación'] as $rt => $rl): ?><a href="?p=registros&amp;t=<?= $rt ?>" class="<?= $p === 'registros' && reg_type($_GET['t'] ?? null) === $rt ? 'on' : '' ?>"><?= $rl ?> <span class="badge"><?= count_reg($rt) ?></span></a><?php endforeach; ?>
      <p class="grp">Textos del sitio</p>
      <?php foreach (CONTENT_SCHEMA as $s => $def): ?><a href="?p=textos&amp;s=<?= e($s) ?>" class="<?= $p === 'textos' && ($_GET['s'] ?? '') === $s ? 'on' : '' ?>"><?= e($def['label']) ?></a><?php endforeach; ?>
      <p class="grp">Cuenta</p>
      <a href="?p=cuenta" class="<?= $p === 'cuenta' ? 'on' : '' ?>">Cambiar contraseña</a>
      <a href="?p=salir">Salir</a>
    </nav>
  </aside>
  <main class="main">
    <div class="top"><span>Hola, <?= e($_SESSION['uname'] ?? '') ?></span><a class="btn ghost" href="../" target="_blank" rel="noopener">Ver el sitio ↗</a></div>
    <?php if ($flash): ?><p class="flash <?= e($flash[0]) ?>"><?= e($flash[1]) ?></p><?php endif; ?>

<?php if ($p === 'inicio'): ?>
    <h1>¿Qué quieres cambiar?</h1>
    <div class="tiles">
      <a class="tile" href="?p=lista&amp;t=eventos"><b>Eventos</b><span>Agregar, editar o quitar eventos</span></a>
      <a class="tile" href="?p=lista&amp;t=socios"><b>Socios</b><span>Logos y nombres de tus socios</span></a>
      <a class="tile" href="?p=registros&amp;t=promo"><b><?= $n = count_reg('promo') ?> <?= $n === 1 ? 'registro' : 'registros' ?></b><span>Personas registradas a la promoción</span></a>
      <a class="tile" href="?p=textos&amp;s=promo"><b>Promoción</b><span><?= promo_active() ? 'Activa en el sitio' : 'Apagada' ?> · cambiar texto, descuento y fecha</span></a>
      <a class="tile" href="?p=registros&amp;t=contacto"><b><?= $n = count_reg('contacto') ?> <?= $n === 1 ? 'mensaje' : 'mensajes' ?></b><span>Del formulario de contacto</span></a>
      <a class="tile" href="?p=registros&amp;t=boletin"><b><?= $n = count_reg('boletin') ?> <?= $n === 1 ? 'suscriptor' : 'suscriptores' ?></b><span>Al boletín de novedades</span></a>
      <a class="tile" href="?p=registros&amp;t=calculadora"><b><?= $n = count_reg('calculadora') ?> <?= $n === 1 ? 'cálculo' : 'cálculos' ?></b><span>Hechos en la calculadora de importación</span></a>
      <a class="tile" href="?p=textos&amp;s=calcp"><b>Calculadora</b><span>Fletes, gastos, aranceles e IVA (no se ven en el sitio)</span></a>
      <a class="tile" href="?p=textos&amp;s=hero"><b>Textos</b><span>Frases de la portada y de cada sección</span></a>
    </div>

<?php elseif ($p === 'textos' && isset(CONTENT_SCHEMA[$_GET['s'] ?? ''])): $s = $_GET['s']; $def = CONTENT_SCHEMA[$s]; ?>
    <h1><?= e($def['label']) ?></h1>
    <form method="post" enctype="multipart/form-data" class="card form">
      <?= csrf_field() ?><input type="hidden" name="accion" value="textos"><input type="hidden" name="seccion" value="<?= e($s) ?>">
      <?php foreach ($def['fields'] as $k => $f): ?><div class="row"><?= field_input($k, $f, c("$s.$k")) ?></div><?php endforeach; ?>
      <button class="btn">Guardar cambios</button>
    </form>

<?php elseif ($p === 'lista' && isset(LIST_SCHEMA[$_GET['t'] ?? ''])): $t = $_GET['t']; $def = LIST_SCHEMA[$t];
    $editId = (int)($_GET['id'] ?? 0); $adding = isset($_GET['nuevo']);
    $edit = null; if ($editId) { $st = db()->prepare('SELECT * FROM items WHERE id = ? AND type = ?'); $st->execute([$editId, $t]); $edit = $st->fetch() ?: null; }
    if ($edit || $adding): $row = $edit ?: ['title' => '', 'subtitle' => '', 'body' => '', 'date' => '', 'place' => '', 'url' => '', 'status' => '', 'image' => '']; ?>
    <h1><?= $edit ? 'Editar ' : 'Nuevo ' ?><?= e($def['singular']) ?></h1>
    <form method="post" enctype="multipart/form-data" class="card form">
      <?= csrf_field() ?><input type="hidden" name="accion" value="item_guardar"><input type="hidden" name="tipo" value="<?= e($t) ?>"><input type="hidden" name="id" value="<?= (int)($edit['id'] ?? 0) ?>">
      <?php foreach ($def['fields'] as $k => $f): ?><div class="row"><?= field_input($k, $f, (string)$row[$k]) ?></div><?php endforeach; ?>
      <div class="actions"><button class="btn">Guardar</button><a class="btn ghost" href="?p=lista&amp;t=<?= e($t) ?>">Cancelar</a></div>
    </form>
    <?php else: $rows = items($t, false); ?>
    <div class="head"><h1><?= e($def['label']) ?></h1><a class="btn" href="?p=lista&amp;t=<?= e($t) ?>&amp;nuevo=1">+ Agregar <?= e($def['singular']) ?></a></div>
    <?php if ($t === 'eventos'): ?><p class="muted">Los próximos eventos se ordenan por fecha. Cuando un evento pasa, se muestra en gris en “Eventos anteriores” (o se oculta, si así lo eliges en su “Estado”). También puedes archivarlo antes con “Estado: Archivado”.</p><?php else: ?><p class="muted">Usa las flechas para cambiar el orden en el que aparecen en el sitio.</p><?php endif; ?>
    <?php if (!$rows): ?><p class="card empty">Todavía no hay nada aquí. Usa “Agregar”.</p><?php endif; ?>
    <ul class="items">
      <?php foreach ($rows as $i => $r): $past = $t === 'eventos' && (($r['date'] !== '' && $r['date'] < date('Y-m-d')) || $r['status'] === 'archivado'); ?>
      <li class="card item<?= !$r['visible'] || $past ? ' dim' : '' ?>">
        <?php if ($r['image'] !== ''): ?><img src="../<?= e(upload_src($r['image'])) ?>" alt=""><?php endif; ?>
        <div class="info">
          <b><?= e($r['title']) ?></b>
          <span><?= e(implode(' · ', array_filter([$r['subtitle'], $r['date'], $r['place']]))) ?><?= !$r['visible'] ? ' · Oculto' : '' ?><?= $past ? ($r['status'] === 'ocultar' ? ' · Ya pasó (oculto)' : ' · En gris (anterior)') : '' ?></span>
        </div>
        <div class="ops">
          <?php foreach (['up' => '↑', 'down' => '↓'] as $dir => $sym): ?>
          <form method="post"><?= csrf_field() ?><input type="hidden" name="accion" value="item_mover"><input type="hidden" name="tipo" value="<?= e($t) ?>"><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><input type="hidden" name="dir" value="<?= $dir ?>"><button class="icon" title="Mover" <?= ($dir === 'up' && $i === 0) || ($dir === 'down' && $i === count($rows) - 1) ? 'disabled' : '' ?>><?= $sym ?></button></form>
          <?php endforeach; ?>
          <form method="post"><?= csrf_field() ?><input type="hidden" name="accion" value="item_visible"><input type="hidden" name="tipo" value="<?= e($t) ?>"><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><button class="btn ghost sm"><?= $r['visible'] ? 'Ocultar' : 'Mostrar' ?></button></form>
          <a class="btn ghost sm" href="?p=lista&amp;t=<?= e($t) ?>&amp;id=<?= (int)$r['id'] ?>">Editar</a>
          <form method="post" onsubmit="return confirm('¿Eliminar definitivamente?')"><?= csrf_field() ?><input type="hidden" name="accion" value="item_borrar"><input type="hidden" name="tipo" value="<?= e($t) ?>"><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><button class="btn danger sm">Eliminar</button></form>
        </div>
      </li>
      <?php endforeach; ?>
    </ul>
    <?php endif; ?>

<?php elseif ($p === 'registros'): $t = reg_type($_GET['t'] ?? null);
    $st = db()->prepare('SELECT * FROM registros WHERE tipo = ? ORDER BY id DESC LIMIT 500'); $st->execute([$t]); $rows = $st->fetchAll(); ?>
    <div class="head"><h1><?= ['promo' => 'Registros a la promoción', 'contacto' => 'Mensajes de contacto', 'boletin' => 'Suscriptores al boletín', 'calculadora' => 'Cálculos de importación'][$t] ?></h1><?php if ($rows): ?><a class="btn" href="?p=csv&amp;t=<?= $t ?>">Descargar Excel (CSV)</a><?php endif; ?></div>
    <?php if (!$rows): ?><p class="card empty">Aún no hay registros.</p><?php else: ?>
    <div class="table-wrap card"><table>
      <?php if ($t === 'calculadora'): ?>
      <thead><tr><th>Fecha</th><th>Producto</th><th>Origen</th><th>Término</th><th>Datos y cálculo</th><th>Correo</th><th></th></tr></thead>
      <?php elseif ($t === 'boletin'): ?>
      <thead><tr><th>Fecha</th><th>Correo</th><th></th></tr></thead>
      <?php else: ?>
      <thead><tr><th>Fecha</th><th>Nombre</th><th>Empresa</th><th>Correo</th><th>Teléfono</th><?php if ($t === 'promo'): ?><th>Producto</th><th>País</th><th>Web</th><th>¿Propietario?</th><th>Imagen</th><?php else: ?><th>Puesto</th><th>Motivo</th><?php endif; ?><th></th></tr></thead>
      <?php endif; ?>
      <tbody>
      <?php foreach ($rows as $r): ?>
        <tr>
          <td><?= e(substr($r['created_at'], 0, 16)) ?></td>
          <?php if ($t === 'calculadora'): ?><td><?= e($r['producto']) ?></td><td><?= e($r['pais']) ?></td><td><?= e($r['motivo']) ?></td><td class="small"><?= e($r['mensaje']) ?></td><td><?= $r['correo'] !== '' ? '<a href="mailto:' . e($r['correo']) . '">' . e($r['correo']) . '</a>' . ($r['nombre'] !== '' ? '<br>' . e($r['nombre']) : '') : '—' ?></td>
          <?php elseif ($t === 'boletin'): ?><td><a href="mailto:<?= e($r['correo']) ?>"><?= e($r['correo']) ?></a></td><?php else: ?>
          <td><?= e($r['nombre']) ?></td><td><?= e($r['empresa']) ?></td>
          <td><a href="mailto:<?= e($r['correo']) ?>"><?= e($r['correo']) ?></a></td><td><?= e($r['telefono']) ?></td>
          <?php endif; ?>
          <?php if ($t === 'boletin' || $t === 'calculadora'): ?><?php elseif ($t === 'promo'): ?><td><?= e($r['producto']) ?></td><td><?= e($r['pais']) ?></td><td><?php if ($r['web'] !== ''): ?><a href="<?= e($r['web']) ?>" target="_blank" rel="noopener noreferrer"><?= e(preg_replace('~^https?://~', '', $r['web'])) ?></a><?php endif; ?></td><td><?= e($r['propietario']) ?></td><td><?php if ($r['adjunto'] !== ''): ?><a href="?p=adjunto&amp;id=<?= (int)$r['id'] ?>" target="_blank" rel="noopener"><img class="thumb" src="?p=adjunto&amp;id=<?= (int)$r['id'] ?>" alt="Imagen del producto"></a><?php endif; ?></td><?php else: ?><td><?= e($r['puesto']) ?></td><td><?= e($r['motivo']) ?></td><?php endif; ?>
          <td><form method="post" onsubmit="return confirm('¿Eliminar este registro?')"><?= csrf_field() ?><input type="hidden" name="accion" value="registro_borrar"><input type="hidden" name="tipo" value="<?= $t ?>"><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><button class="icon" title="Eliminar">×</button></form></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
    <?php endif; ?>

<?php elseif ($p === 'cuenta'): ?>
    <h1>Cambiar contraseña</h1>
    <form method="post" class="card form">
      <?= csrf_field() ?><input type="hidden" name="accion" value="clave">
      <div class="row"><label for="a">Contraseña actual</label><input id="a" type="password" name="actual" autocomplete="current-password" required></div>
      <div class="row"><label for="n">Nueva contraseña (mínimo 10 caracteres)</label><input id="n" type="password" name="nueva" autocomplete="new-password" required></div>
      <div class="row"><label for="n2">Repite la nueva contraseña</label><input id="n2" type="password" name="nueva2" autocomplete="new-password" required></div>
      <button class="btn">Guardar</button>
    </form>
<?php else: ?>
    <p class="card empty">Página no encontrada. <a href="./">Volver al inicio</a></p>
<?php endif; ?>
  </main>
</div>
<?php endif; ?>
</body>
</html>
