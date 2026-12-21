<?php
/**
 * Admin · crear / editar un registro de una colección.
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();

$c = (string)($_GET['c'] ?? '');
if (!isset($COLECCIONES[$c])) redirigir('/admin/');
$col = $COLECCIONES[$c];
$id = (int)($_GET['id'] ?? 0);
$reg = $id ? fila("SELECT * FROM `$c` WHERE id = ?", [$id]) : null;
if ($id && !$reg) redirigir('/admin/lista.php?c=' . $c);
$errores = [];

/* ---------- Guardar ---------- */
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();
    $datos = [];
    foreach ($col['campos'] as $k => [$etq, $tipo, $op]) {
        $v = $_POST[$k] ?? '';
        switch ($tipo) {
            case 'image':
            case 'file':
                try {
                    $v = valor_archivo($k, (string)$v, $tipo, $_FILES['archivo_' . $k] ?? null);
                } catch (RuntimeException $ex) {
                    $errores[] = $etq . ': ' . $ex->getMessage();
                    $v = (string)($_POST[$k] ?? '');
                }
                break;
            case 'checks':
                $v = implode(',', array_filter(array_map('trim', (array)$v)));
                break;
            case 'bool':
                $v = $v === '1' ? 1 : 0;
                break;
            case 'number':
            case 'empresa':
                $v = $v === '' ? null : (int)$v;
                break;
            case 'date':
                $v = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$v) ? $v : null;
                break;
            case 'url':
                $v = trim((string)$v);
                if ($v !== '' && !preg_match('#^(https?://|/|mailto:)#i', $v)) $v = 'https://' . $v;
                break;
            default:
                $v = str_replace("\r\n", "\n", trim((string)$v));
                if (!empty($op['max'])) $v = mb_substr($v, 0, (int)$op['max']);
        }
        if (!empty($op['requerido']) && ($v === '' || $v === null)) $errores[] = $etq . ' es obligatorio.';
        $datos[$k] = $v;
    }

    // Slug único
    foreach ($col['campos'] as $k => [$etq, $tipo, $op]) {
        if ($tipo !== 'slug') continue;
        $base = slugify($datos[$k] ?: (string)($datos[$op['de']] ?? ''));
        $slug = $base;
        for ($n = 2; valor("SELECT id FROM `$c` WHERE slug = ? AND id <> ?", [$slug, $id]); $n++) $slug = $base . '-' . $n;
        $datos[$k] = $slug;
    }

    $datos['publicado'] = ($_POST['publicado'] ?? '0') === '1' ? 1 : 0;
    $datos['orden'] = (int)($_POST['orden'] ?? 0);

    if (!$errores || $id) {
        $cols = array_keys($datos);
        if ($id) {
            q("UPDATE `$c` SET " . implode(', ', array_map(fn($k) => "`$k` = ?", $cols)) . ' WHERE id = ?', [...array_values($datos), $id]);
        } else {
            q("INSERT INTO `$c` (`" . implode('`, `', $cols) . '`) VALUES (' . implode(', ', array_fill(0, count($cols), '?')) . ')', array_values($datos));
            $id = (int)db()->lastInsertId();
        }
        flash($errores ? 'error' : 'ok', $errores ? 'Guardado con avisos: ' . implode(' · ', $errores) : 'Guardado.');
        redirigir('/admin/editar.php?c=' . $c . '&id=' . $id);
    }
    $reg = array_merge($reg ?? [], $datos);
}

$titulo = $reg ? ($reg[array_key_first($col['campos'])] ?: 'Editar') : 'Nuevo ' . $col['singular'];
admin_inicio($titulo, 'col-' . $c);
?>
<p class="adm-ayuda"><a href="/admin/lista.php?c=<?= e($c) ?>">← <?= e($col['titulo']) ?></a>
    <?php if ($reg && $col['ruta'] && !empty($reg['slug']) && !empty($reg['publicado'])): ?> · <a href="<?= e($col['ruta'] . $reg['slug']) ?>" target="_blank" rel="noopener">Ver en el sitio ↗</a><?php endif; ?>
</p>
<?php if ($errores): ?><p class="aviso aviso--error"><?= e(implode(' · ', $errores)) ?></p><?php endif; ?>

<form method="post" enctype="multipart/form-data" class="adm-form" data-aviso-cambios>
    <?= csrf_campo() ?>
    <fieldset class="adm-seccion">
        <legend>Datos</legend>
        <?php foreach ($col['campos'] as $k => [$etq, $tipo, $op]): ?>
            <?= campo_admin($k, $reg[$k] ?? '', $etq, $tipo, $op) ?>
        <?php endforeach; ?>
    </fieldset>
    <fieldset class="adm-seccion">
        <legend>Publicación</legend>
        <?= campo_admin('publicado', (string)($reg['publicado'] ?? '0'), 'Publicado (visible en el sitio)', 'bool') ?>
        <?= campo_admin('orden', (string)($reg['orden'] ?? '0'), 'Orden (menor aparece primero)', 'number') ?>
        <?php if ($reg && !empty($reg['actualizado'])): ?><p><small>Última edición: <?= e(date('d/m/Y H:i', strtotime($reg['actualizado']))) ?></small></p><?php endif; ?>
    </fieldset>
    <div class="adm-barra-guardar"><button class="adm-btn" type="submit">Guardar</button></div>
</form>
<?php admin_fin();
