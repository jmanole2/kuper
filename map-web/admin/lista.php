<?php
/**
 * Admin · listado de una colección (empresas, historias, reportes, FAQ, equipo, aliados).
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();

$c = (string)($_GET['c'] ?? '');
if (!isset($COLECCIONES[$c])) redirigir('/admin/');
$col = $COLECCIONES[$c];
$campos = $col['campos'];
$principal = array_key_first($campos);

/* ---------- Acciones ---------- */
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();
    $id = (int)($_POST['id'] ?? 0);
    $accion = (string)($_POST['accion'] ?? '');
    if ($accion === 'publicar') {
        q("UPDATE `$c` SET publicado = 1 - publicado WHERE id = ?", [$id]);
        flash('ok', 'Estado de publicación actualizado.');
    } elseif ($accion === 'borrar') {
        q("DELETE FROM `$c` WHERE id = ?", [$id]);
        flash('ok', 'Registro eliminado.');
    } elseif ($accion === 'orden' && is_array($_POST['orden'] ?? null)) {
        foreach ($_POST['orden'] as $oid => $o) q("UPDATE `$c` SET orden = ? WHERE id = ?", [(int)$o, (int)$oid]);
        flash('ok', 'Orden guardado.');
    }
    redirigir('/admin/lista.php?' . http_build_query(array_filter(['c' => $c, 'q' => $_GET['q'] ?? '', 'estado' => $_GET['estado'] ?? ''])));
}

/* ---------- Consulta ---------- */
$buscar = trim((string)($_GET['q'] ?? ''));
$estado = (string)($_GET['estado'] ?? '');
$where = ['1'];
$params = [];
if ($buscar !== '') { $where[] = "`$principal` LIKE ?"; $params[] = '%' . $buscar . '%'; }
if ($estado === 'pub') $where[] = 'publicado = 1';
if ($estado === 'borrador') $where[] = 'publicado = 0';
$registros = filas("SELECT * FROM `$c` WHERE " . implode(' AND ', $where) . ' ORDER BY ' . $col['orden'] . ' LIMIT 500', $params);

admin_inicio($col['titulo'], 'col-' . $c);
?>
<div class="adm-acciones">
    <a class="adm-btn" href="/admin/editar.php?c=<?= e($c) ?>">+ Nuevo <?= e($col['singular']) ?></a>
    <?php if ($c === 'empresas'): ?>
        <a class="adm-btn adm-btn--borde" href="/admin/importar.php">Importar desde hoja de cálculo (CSV)</a>
    <?php endif; ?>
    <a class="adm-btn adm-btn--borde" href="/admin/exportar.php?c=<?= e($c) ?>">Exportar CSV</a>
    <form method="get" class="adm-buscar">
        <input type="hidden" name="c" value="<?= e($c) ?>">
        <input type="search" name="q" value="<?= e($buscar) ?>" placeholder="Buscar…" aria-label="Buscar">
        <select name="estado" aria-label="Estado" onchange="this.form.submit()">
            <option value="">Todos</option>
            <option value="pub"<?= $estado === 'pub' ? ' selected' : '' ?>>Publicados</option>
            <option value="borrador"<?= $estado === 'borrador' ? ' selected' : '' ?>>Borradores</option>
        </select>
    </form>
</div>

<?php if (!$registros): ?>
    <p class="adm-tarjeta">No hay registros<?= $buscar !== '' ? ' con esa búsqueda' : '' ?>.</p>
<?php else: ?>
<form method="post" id="form-orden"><?= csrf_campo() ?><input type="hidden" name="accion" value="orden"></form>
<div class="adm-tabla-envoltura">
<table class="adm-tabla">
    <thead>
        <tr>
            <?php foreach ($col['lista'] as $k): ?><th><?= e($campos[$k][0] ?? $k) ?></th><?php endforeach; ?>
            <th>Orden</th><th>Estado</th><th><span class="sr">Acciones</span></th>
        </tr>
    </thead>
    <tbody>
    <?php foreach ($registros as $r): ?>
        <tr>
            <?php foreach ($col['lista'] as $k):
                $tipo = $campos[$k][1] ?? 'text';
                $v = $r[$k] ?? ''; ?>
                <td>
                    <?php if ($tipo === 'image'): ?>
                        <?= $v ? '<img class="adm-mini" src="' . e(media($v)) . '" alt="">' : '<span class="adm-mini adm-mini--vacio"></span>' ?>
                    <?php elseif ($k === $principal): ?>
                        <a href="/admin/editar.php?c=<?= e($c) ?>&amp;id=<?= (int)$r['id'] ?>"><strong><?= e($v) ?></strong></a>
                    <?php elseif ($tipo === 'select' && !empty($campos[$k][2]['opciones'][$v])): ?>
                        <?= e($campos[$k][2]['opciones'][$v]) ?>
                    <?php elseif ($tipo === 'date'): ?>
                        <?= e(fecha_corta($v)) ?>
                    <?php else: ?>
                        <?= e(recorta((string)$v, 60)) ?>
                    <?php endif; ?>
                </td>
            <?php endforeach; ?>
            <td><input class="adm-orden" type="number" name="orden[<?= (int)$r['id'] ?>]" value="<?= (int)$r['orden'] ?>" form="form-orden" aria-label="Orden"></td>
            <td>
                <form method="post">
                    <?= csrf_campo() ?><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><input type="hidden" name="accion" value="publicar">
                    <button class="badge badge--<?= $r['publicado'] ? 'pub' : 'borrador' ?>" type="submit" title="Cambiar"><?= $r['publicado'] ? 'Publicado' : 'Borrador' ?></button>
                </form>
            </td>
            <td class="adm-tabla__acc">
                <a href="/admin/editar.php?c=<?= e($c) ?>&amp;id=<?= (int)$r['id'] ?>">Editar</a>
                <?php if ($col['ruta'] && $r['publicado'] && !empty($r['slug'])): ?>
                    <a href="<?= e($col['ruta'] . $r['slug']) ?>" target="_blank" rel="noopener">Ver ↗</a>
                <?php endif; ?>
                <form method="post" data-confirmar="¿Eliminar «<?= e($r[$principal]) ?>»? No se puede deshacer.">
                    <?= csrf_campo() ?><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><input type="hidden" name="accion" value="borrar">
                    <button type="submit" class="peligro">Eliminar</button>
                </form>
            </td>
        </tr>
    <?php endforeach; ?>
    </tbody>
</table>
</div>
<button class="adm-btn adm-btn--borde" type="submit" form="form-orden">Guardar orden</button>
<?php endif; ?>
<?php admin_fin();
