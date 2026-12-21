<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'plataforma';
$seo = ['migas' => [['Inicio', '/'], ['Nuestra plataforma', '/plataforma']]];
$colores = ['lima', 'blanca', 'naranja', 'morado', 'azul'];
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

<?= cabecera_pagina('plataforma', $seo['migas']) ?>

<!-- Índice de los tres componentes -->
<nav class="contenedor indice-comp" aria-label="Componentes de la plataforma">
    <?php foreach (['c1' => 'aceleracion', 'c2' => 'post-aceleracion', 'c3' => 'ecosistema'] as $k => $ancla): ?>
        <a href="#<?= $ancla ?>"><span>0<?= substr($k, 1) ?></span><?= ce('plataforma', $k . '_titulo') ?></a>
    <?php endforeach; ?>
</nav>

<!-- 01 -->
<section class="contenedor seccion" id="aceleracion">
    <div class="grid-2 grid-2--abajo">
        <div class="pila">
            <span class="num-grande">01</span>
            <h2 class="titulo-lg"><?= ch('plataforma', 'c1_titulo') ?></h2>
            <p class="lead"><strong><?= ce('plataforma', 'c1_bajada') ?></strong></p>
        </div>
        <?= cp('plataforma', 'c1_texto') ?>
    </div>
    <h3 class="titulo-sm"><?= ch('plataforma', 'fortalecer_titulo') ?></h3>
    <div class="grid-5">
        <?php foreach (c('plataforma', 'fortalecer') as $i => $f): ?>
            <div class="tarjeta-color tarjeta-color--<?= $colores[$i % 5] ?>" style="--giro: <?= [-2, 1.5, -1, 2, -1.5][$i % 5] ?>deg">
                <strong><?= e($f['titulo']) ?></strong>
                <span><?= e($f['texto']) ?></span>
            </div>
        <?php endforeach; ?>
    </div>
    <div class="tarjeta tarjeta--linea">
        <h3 class="titulo-xs"><?= ch('plataforma', 'herr_titulo') ?></h3>
        <?= cp('plataforma', 'herr_texto') ?>
        <div><a class="btn btn--azul" href="/convocatoria"><?= ce('plataforma', 'herr_cta') ?> →</a></div>
    </div>
</section>

<!-- 02 -->
<section class="fondo-carbon" id="post-aceleracion">
    <div class="contenedor seccion">
        <div class="grid-2 grid-2--abajo">
            <div class="pila">
                <span class="num-grande num-grande--lima">02</span>
                <h2 class="titulo-lg"><?= ch('plataforma', 'c2_titulo') ?></h2>
                <p class="lead"><strong><?= ce('plataforma', 'c2_bajada') ?></strong></p>
            </div>
            <?= cp('plataforma', 'c2_texto') ?>
        </div>
        <div class="grid-2">
            <?php foreach (c('plataforma', 'c2_items') as $it): ?>
                <article class="tarjeta tarjeta--oscura">
                    <h3 class="titulo-xs"><?= e($it['titulo']) ?>*</h3>
                    <?= parrafos($it['texto']) ?>
                </article>
            <?php endforeach; ?>
        </div>
    </div>
</section>

<!-- 03 -->
<section class="contenedor seccion" id="ecosistema">
    <div class="pila">
        <span class="num-grande">03</span>
        <h2 class="titulo-lg"><?= ch('plataforma', 'c3_titulo') ?></h2>
        <p class="lead"><strong><?= ce('plataforma', 'c3_bajada') ?></strong></p>
    </div>
    <div class="grid-2">
        <?php foreach (c('plataforma', 'c3_items') as $it): ?>
            <article class="tarjeta">
                <h3 class="titulo-xs"><?= e($it['titulo']) ?></h3>
                <?= parrafos($it['texto']) ?>
            </article>
        <?php endforeach; ?>
    </div>
</section>

<!-- Comunicación transversal -->
<section class="contenedor seccion--sin-top">
    <div class="bloque-color bloque-color--azul bloque-color--solo">
        <div class="bloque-color__txt">
            <span class="pill pill--blanca">Comunicación, PR &amp; Media</span>
            <h2 class="titulo-lg"><?= ch('plataforma', 'com_titulo') ?></h2>
            <?= cp('plataforma', 'com_texto') ?>
            <div><a class="btn btn--lima" href="/ecosistema"><?= ce('plataforma', 'com_cta') ?> →</a></div>
        </div>
    </div>
    <p class="nota"><?= ce('plataforma', 'nota') ?></p>
</section>

<?= bloque_newsletter() ?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
