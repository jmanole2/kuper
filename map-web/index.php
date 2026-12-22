<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'inicio';
$seo = ['canonical' => '/'];

$destacadas = filas('SELECT * FROM empresas WHERE publicado = 1 ORDER BY destacada DESC, orden ASC, RAND() LIMIT 4');
$historias  = filas('SELECT * FROM historias WHERE publicado = 1 ORDER BY destacada DESC, fecha DESC LIMIT 3');
$reportes   = filas('SELECT * FROM reportes WHERE publicado = 1 ORDER BY destacada DESC, anio DESC, orden ASC LIMIT 3');
$heroFoto   = c('inicio', 'hero_foto');
?>
<!DOCTYPE html>
<html lang="es-MX">
<head>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/seo.php'; ?>
<?php if ($heroFoto): ?>
    <link rel="preload" as="image" href="<?= e(media($heroFoto)) ?>" fetchpriority="high">
<?php endif; ?>
    <!-- Styles & JS -->
    <?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/ss.php'; ?>
</head>
<body>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/header.php'; ?>

<!-- Hero -->
<section class="hero">
    <div class="hero__foto">
        <?php if ($heroFoto): ?><?= img($heroFoto, c('inicio', 'hero_h1'), '', false, '100vw') ?><?php endif; ?>
    </div>
    <div class="contenedor hero__in">
        <span class="pill pill--lima pill--lg"><?= ce('inicio', 'hero_etiqueta') ?></span>
        <h1 class="titulo-xl"><?= ch('inicio', 'hero_h1') ?></h1>
        <?= cp('inicio', 'hero_texto', 'lead') ?>
        <div><a class="btn btn--lima btn--xl" href="/plataforma"><?= ce('inicio', 'hero_cta') ?> →</a></div>
    </div>
    <?php if ($p = c('inicio', 'hero_persona')): ?>
        <span class="etiqueta-nombre" aria-hidden="true">
            <span><?= e($p) ?></span>
            <svg width="90" height="60" viewBox="0 0 96 56" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 30c6-22 26-26 30-12 3 10-12 12-14 2-3-14 20-18 44 6"/><path d="M66 26l10 2-4 10"/></svg>
        </span>
    <?php endif; ?>
</section>

<?= banner_convocatoria() ?>

<!-- ¿Qué es el MAP? + cifras -->
<section class="contenedor seccion grid-2">
    <div class="pila">
        <h2 class="titulo-lg"><?= ch('inicio', 'que_titulo') ?></h2>
        <?= cp('inicio', 'que_texto') ?>
        <a class="enlace" href="/nosotros"><?= ce('inicio', 'que_cta') ?> →</a>
        <div class="logos-alianza">
            <?php foreach (c('global', 'logos_alianza') as $l): ?>
                <span class="logo-caja"><?= !empty($l['logo']) ? img($l['logo'], $l['nombre']) : e($l['nombre']) ?></span>
            <?php endforeach; ?>
        </div>
    </div>
    <div class="pila">
        <h2 class="titulo-sm"><?= ch('inicio', 'cifras_titulo') ?></h2>
        <div class="cifras">
            <?php foreach (c('inicio', 'cifras') as $cf): ?>
                <div class="cifra"><span class="cifra__num"><?= e($cf['numero']) ?></span><span><?= e($cf['texto']) ?></span></div>
            <?php endforeach; ?>
        </div>
    </div>
</section>

<!-- ¿Cómo quieres sumarte? -->
<section class="contenedor seccion seccion--sin-top">
    <h2 class="titulo-md"><?= ch('inicio', 'sumarte_titulo') ?></h2>
    <div class="grid-3">
        <?php foreach (c('inicio', 'sumarte') as $i => $s): ?>
            <a class="tarjeta-ruta tarjeta-ruta--<?= ['lima', 'carbon', 'blanca'][$i % 3] ?>" href="<?= e($s['url']) ?>">
                <strong><?= e($s['titulo']) ?></strong>
                <span><?= e($s['texto']) ?></span>
                <span class="tarjeta-ruta__enlace"><?= e($s['enlace']) ?> →</span>
            </a>
        <?php endforeach; ?>
    </div>
</section>

<!-- Empresas sociales destacadas -->
<?php if ($destacadas): ?>
<section class="fondo-carbon">
    <div class="contenedor seccion">
        <div class="cabecera-seccion">
            <div class="pila">
                <h2 class="titulo-lg"><?= ch('inicio', 'emp_titulo') ?></h2>
                <?= cp('inicio', 'emp_texto') ?>
            </div>
            <a class="enlace enlace--lima" href="/empresas-sociales"><?= ce('inicio', 'emp_cta') ?> →</a>
        </div>
        <div class="grid-4 grid-tarjetas">
            <?php foreach ($destacadas as $i => $emp) echo tarjeta_empresa($emp, $i); ?>
        </div>
    </div>
</section>
<?php endif; ?>

<!-- Tira de stickers (galería) -->
<?= tira_stickers() ?>

<!-- Componentes -->
<section class="contenedor seccion">
    <div class="grid-2 grid-2--abajo">
        <h2 class="titulo-lg"><?= ch('inicio', 'comp_titulo') ?></h2>
        <?= cp('inicio', 'comp_texto', 'lead') ?>
    </div>
    <div class="grid-3">
        <?php foreach (['c1', 'c2', 'c3'] as $n => $k): ?>
            <div class="tarjeta">
                <span class="num-grande">0<?= $n + 1 ?></span>
                <strong class="titulo-xs"><?= ce('plataforma', $k . '_titulo') ?></strong>
                <span><?= ce('plataforma', $k . '_bajada') ?></span>
            </div>
        <?php endforeach; ?>
    </div>
    <a class="enlace" href="/plataforma"><?= ce('inicio', 'comp_cta') ?> →</a>
</section>

<!-- evolve -->
<section class="contenedor seccion--sin-top">
    <div class="bloque-color bloque-color--morado">
        <div class="bloque-color__txt">
            <span class="pill pill--blanca">evolve</span>
            <h2 class="titulo-lg"><?= ch('inicio', 'evolve_titulo') ?></h2>
            <?= cp('inicio', 'evolve_texto') ?>
            <div><a class="btn btn--lima" href="/ecosistema#evolve"><?= ce('inicio', 'evolve_cta') ?></a></div>
        </div>
        <div class="bloque-color__foto<?= c('inicio', 'evolve_foto') ? '' : ' bloque-color__foto--stickers' ?>">
            <?php if ($f = c('inicio', 'evolve_foto')): echo img($f, 'evolve');
            else: foreach (filas('SELECT * FROM galeria WHERE publicado = 1 AND sticker = 1 ORDER BY RAND() LIMIT 3') as $g) echo sticker_galeria($g, false);
            endif; ?>
        </div>
    </div>
</section>

<!-- Historias -->
<?php if ($historias): ?>
<section class="fondo-blanco">
    <div class="contenedor seccion">
        <div class="cabecera-seccion">
            <div class="pila">
                <h2 class="titulo-lg"><?= ch('inicio', 'hist_titulo') ?></h2>
                <?= cp('inicio', 'hist_texto') ?>
            </div>
            <a class="enlace" href="/historias"><?= ce('inicio', 'hist_cta') ?> →</a>
        </div>
        <div class="grid-3">
            <?php foreach ($historias as $h) echo tarjeta_historia($h); ?>
        </div>
    </div>
</section>
<?php endif; ?>

<!-- Reportes -->
<?php if ($reportes): ?>
<section class="contenedor seccion grid-2">
    <div class="pila">
        <h2 class="titulo-md"><?= ch('inicio', 'rep_titulo') ?></h2>
        <?= cp('inicio', 'rep_texto') ?>
        <a class="enlace" href="/impacto#reportes"><?= ce('inicio', 'rep_cta') ?> →</a>
    </div>
    <?= lista_reportes($reportes) ?>
</section>
<?php endif; ?>

<?= bloque_newsletter() ?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
