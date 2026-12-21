<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'impacto';
$seo = ['migas' => [['Inicio', '/'], ['Impacto', '/impacto']]];
$reportes = filas('SELECT * FROM reportes WHERE publicado = 1 ORDER BY anio DESC, orden ASC');
?>
<!DOCTYPE html>
<html lang="es-MX">
<head>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/seo.php'; ?>
    <!-- Styles & JS -->
    <?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/ss.php'; ?>
</head>
<body>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/header.php'; ?>

<?= cabecera_pagina('impacto', $seo['migas']) ?>

<section class="contenedor seccion">
    <h2 class="titulo-md"><?= ch('impacto', 'tray_titulo') ?></h2>
    <div class="cifras cifras--3">
        <?php foreach (c('impacto', 'trayectoria') as $t): ?>
            <div class="cifra">
                <span class="cifra__num"><?= e($t['numero']) ?></span>
                <strong><?= e($t['titulo']) ?></strong>
                <span><?= e($t['texto']) ?></span>
            </div>
        <?php endforeach; ?>
    </div>
</section>

<section class="fondo-azul">
    <div class="contenedor seccion">
        <h2 class="titulo-lg"><?= ch('impacto', 'g5_titulo') ?></h2>
        <div class="cifras cifras--4 cifras--claras">
            <?php foreach (c('impacto', 'g5') as $d): ?>
                <div class="cifra"><span class="cifra__num"><?= e($d['numero']) ?></span><span><?= e($d['texto']) ?></span></div>
            <?php endforeach; ?>
        </div>
        <p class="nota"><?= ce('impacto', 'g5_nota') ?></p>
    </div>
</section>

<section class="contenedor seccion grid-2">
    <div class="pila">
        <h2 class="titulo-lg"><?= ch('impacto', 'personas_titulo') ?></h2>
        <?= cp('impacto', 'personas_texto') ?>
        <div><a class="btn btn--azul" href="/empresas-sociales"><?= ce('impacto', 'personas_cta') ?> →</a></div>
    </div>
    <?php if ($n = c('impacto', 'benef_numero')): ?>
        <div class="tarjeta tarjeta--lima tarjeta--giro destacado">
            <span class="cifra__num"><?= e($n) ?></span>
            <strong><?= ce('impacto', 'benef_texto') ?></strong>
            <?php if ($fu = c('impacto', 'benef_fuente')): ?><span class="nota"><?= e($fu) ?></span><?php endif; ?>
        </div>
    <?php endif; ?>
</section>

<?php if ($reportes): ?>
<section class="fondo-blanco" id="reportes">
    <div class="contenedor seccion grid-2">
        <div class="pila">
            <h2 class="titulo-lg"><?= ch('impacto', 'rep_titulo') ?></h2>
            <?= cp('impacto', 'rep_texto') ?>
        </div>
        <?= lista_reportes($reportes) ?>
    </div>
</section>
<?php endif; ?>

<?= bloque_newsletter() ?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
