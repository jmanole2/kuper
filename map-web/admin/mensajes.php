<?php
/**
 * Admin · mensajes de formularios, suscriptores y registros de interés.
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();

$tipos = ['' => 'Todos', 'contacto' => 'Contacto', 'alianza' => 'Alianzas', 'newsletter' => 'Newsletter', 'interes' => 'Interés convocatoria'];
$tipo = (string)($_GET['tipo'] ?? '');
if (!isset($tipos[$tipo])) $tipo = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();
    $id = (int)($_POST['id'] ?? 0);
    match ((string)($_POST['accion'] ?? '')) {
        'leido'  => q('UPDATE mensajes SET leido = 1 - leido WHERE id = ?', [$id]),
        'borrar' => q('DELETE FROM mensajes WHERE id = ?', [$id]),
        'todos'  => q('UPDATE mensajes SET leido = 1' . ($tipo ? ' WHERE tipo = ?' : ''), $tipo ? [$tipo] : []),
        default  => null,
    };
    redirigir('/admin/mensajes.php' . ($tipo ? '?tipo=' . $tipo : ''));
}

$pag = max(1, (int)($_GET['pagina'] ?? 1));
$por = 50;
$where = $tipo ? 'WHERE tipo = ?' : '';
$params = $tipo ? [$tipo] : [];
$total = (int)valor("SELECT COUNT(*) FROM mensajes $where", $params);
$rows = filas("SELECT * FROM mensajes $where ORDER BY creado DESC LIMIT $por OFFSET " . (($pag - 1) * $por), $params);

admin_inicio('Mensajes', 'mensajes');
?>
<div class="adm-acciones">
    <nav class="adm-chips">
        <?php foreach ($tipos as $k => $t): ?><a href="/admin/mensajes.php<?= $k ? '?tipo=' . $k : '' ?>"<?= $tipo === $k ? ' aria-current="page"' : '' ?>><?= e($t) ?></a><?php endforeach; ?>
    </nav>
    <a class="adm-btn adm-btn--borde" href="/admin/exportar.php?c=mensajes<?= $tipo ? '&amp;tipo=' . $tipo : '' ?>">Exportar CSV</a>
    <form method="post"><?= csrf_campo() ?><input type="hidden" name="accion" value="todos"><button class="adm-btn adm-btn--borde" type="submit">Marcar todo como leído</button></form>
</div>
<p><small><?= $total ?> registros. Las personas que se suscriben al newsletter se exportan en CSV para cargarlas en la herramienta de envío.</small></p>

<?php if ($rows): ?>
<div class="adm-mensajes">
    <?php foreach ($rows as $m): ?>
        <article class="adm-tarjeta adm-mensaje<?= $m['leido'] ? '' : ' no-leido' ?>">
            <header>
                <span class="badge"><?= e($tipos[$m['tipo']] ?? $m['tipo']) ?></span>
                <strong><?= e($m['nombre'] ?: $m['email']) ?></strong>
                <?php if ($m['organizacion']): ?> · <?= e($m['organizacion']) ?><?php endif; ?>
                <small><?= e(date('d/m/Y H:i', strtotime($m['creado']))) ?></small>
            </header>
            <p><a href="mailto:<?= e($m['email']) ?>"><?= e($m['email']) ?></a><?= $m['motivo'] ? ' · ' . e($m['motivo']) : '' ?><?= $m['pagina'] ? ' · desde ' . e($m['pagina']) : '' ?></p>
            <?php if ($m['mensaje']): ?><div class="adm-mensaje__txt"><?= parrafos($m['mensaje']) ?></div><?php endif; ?>
            <footer>
                <form method="post"><?= csrf_campo() ?><input type="hidden" name="id" value="<?= (int)$m['id'] ?>"><input type="hidden" name="accion" value="leido"><button type="submit"><?= $m['leido'] ? 'Marcar no leído' : 'Marcar leído' ?></button></form>
                <form method="post" data-confirmar="¿Eliminar este registro?"><?= csrf_campo() ?><input type="hidden" name="id" value="<?= (int)$m['id'] ?>"><input type="hidden" name="accion" value="borrar"><button type="submit" class="peligro">Eliminar</button></form>
            </footer>
        </article>
    <?php endforeach; ?>
</div>
<?php if ($total > $por): ?>
    <nav class="adm-chips"><?php for ($p = 1; $p <= ceil($total / $por); $p++): ?><a href="?<?= e(http_build_query(array_filter(['tipo' => $tipo, 'pagina' => $p]))) ?>"<?= $p === $pag ? ' aria-current="page"' : '' ?>><?= $p ?></a><?php endfor; ?></nav>
<?php endif; ?>
<?php else: ?>
    <p class="adm-tarjeta">No hay registros.</p>
<?php endif; ?>
<?php admin_fin();
