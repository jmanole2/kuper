<?php
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();

$cuentas = [];
foreach ($COLECCIONES as $k => $col) {
    $cuentas[$k] = [
        'total' => (int)valor("SELECT COUNT(*) FROM `$k`"),
        'pub'   => (int)valor("SELECT COUNT(*) FROM `$k` WHERE publicado = 1"),
    ];
}
$mensajes = filas('SELECT * FROM mensajes ORDER BY creado DESC LIMIT 8');
$suscritos = (int)valor('SELECT COUNT(*) FROM mensajes WHERE tipo = "newsletter"');
$interes = (int)valor('SELECT COUNT(*) FROM mensajes WHERE tipo = "interes"');
$ultimos = filas('SELECT c.pagina, c.clave, c.actualizado, u.nombre FROM contenidos c LEFT JOIN usuarios u ON u.id = c.actualizado_por ORDER BY c.actualizado DESC LIMIT 6');
$cv = convocatoria();

admin_inicio('Escritorio', 'inicio');
?>
<div class="adm-grid">
    <section class="adm-tarjeta adm-tarjeta--azul">
        <h2>Convocatoria</h2>
        <p class="adm-grande"><?= e(ESTADOS_CONVOCATORIA[$cv['estado']]) ?></p>
        <p><?= e($cv['texto']) ?></p>
        <p><small><?= ajuste('conv_modo') === 'auto' ? 'Cambia sola según las fechas.' : 'Estado manual.' ?></small></p>
        <a class="adm-btn adm-btn--lima" href="/admin/convocatoria.php">Cambiar estado</a>
    </section>

    <section class="adm-tarjeta">
        <h2>Contenido publicado</h2>
        <ul class="adm-cifras">
            <?php foreach ($COLECCIONES as $k => $col): ?>
                <li><a href="/admin/lista.php?c=<?= e($k) ?>"><strong><?= $cuentas[$k]['pub'] ?></strong> <?= e($col['titulo']) ?></a>
                    <?php if ($cuentas[$k]['total'] > $cuentas[$k]['pub']): ?><small>+<?= $cuentas[$k]['total'] - $cuentas[$k]['pub'] ?> borradores</small><?php endif; ?></li>
            <?php endforeach; ?>
        </ul>
    </section>

    <section class="adm-tarjeta">
        <h2>Audiencia</h2>
        <ul class="adm-cifras">
            <li><a href="/admin/mensajes.php?tipo=newsletter"><strong><?= $suscritos ?></strong> suscriptores al newsletter</a></li>
            <li><a href="/admin/mensajes.php?tipo=interes"><strong><?= $interes ?></strong> registros de interés en la convocatoria</a></li>
        </ul>
    </section>
</div>

<div class="adm-grid adm-grid--2">
    <section class="adm-tarjeta">
        <h2>Mensajes recientes</h2>
        <?php if ($mensajes): ?>
            <table class="adm-tabla">
                <tbody>
                <?php foreach ($mensajes as $m): ?>
                    <tr class="<?= $m['leido'] ? '' : 'no-leido' ?>">
                        <td><span class="badge"><?= e($m['tipo']) ?></span></td>
                        <td><?= e($m['nombre'] ?: $m['email']) ?><br><small><?= e(recorta((string)$m['mensaje'], 70)) ?></small></td>
                        <td><small><?= e(date('d/m H:i', strtotime($m['creado']))) ?></small></td>
                    </tr>
                <?php endforeach; ?>
                </tbody>
            </table>
            <a href="/admin/mensajes.php">Ver todos →</a>
        <?php else: ?>
            <p>Aún no hay mensajes.</p>
        <?php endif; ?>
    </section>

    <section class="adm-tarjeta">
        <h2>Últimos cambios en páginas</h2>
        <?php if ($ultimos): ?>
            <ul class="adm-lista">
                <?php foreach ($ultimos as $c): ?>
                    <li><a href="/admin/paginas.php?p=<?= e($c['pagina']) ?>"><?= e($CONTENIDOS[$c['pagina']]['titulo'] ?? $c['pagina']) ?></a> · <?= e(campo_def($c['pagina'], $c['clave'])[0] ?? $c['clave']) ?>
                        <small><?= e(date('d/m/Y H:i', strtotime($c['actualizado']))) ?><?= $c['nombre'] ? ' · ' . e($c['nombre']) : '' ?></small></li>
                <?php endforeach; ?>
            </ul>
        <?php else: ?>
            <p>Las páginas muestran los textos del documento maestro V04. Edítalos en <strong>Páginas</strong>.</p>
        <?php endif; ?>
    </section>
</div>
<?php admin_fin();
