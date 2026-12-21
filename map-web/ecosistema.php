<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'ecosistema';
$seo = ['migas' => [['Inicio', '/'], ['Ecosistema y alianzas', '/ecosistema']]];
$aliados = filas('SELECT * FROM aliados WHERE publicado = 1 ORDER BY orden, nombre');
$visitas = filas('SELECT * FROM historias WHERE publicado = 1 AND tipo = "field" ORDER BY fecha DESC LIMIT 3');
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

<?= cabecera_pagina('ecosistema', $seo['migas'], 'morado') ?>

<!-- Comunidad MAP -->
<section class="contenedor seccion grid-2" id="comunidad-map">
    <div class="pila">
        <span class="pill pill--lima">Una vez MAP, siempre MAP</span>
        <h2 class="titulo-lg"><?= ch('ecosistema', 'comunidad_titulo') ?></h2>
        <?= cp('ecosistema', 'comunidad_texto') ?>
        <div><a class="btn btn--azul" href="/empresas-sociales"><?= ce('ecosistema', 'comunidad_cta') ?> →</a></div>
    </div>
    <div class="foto-giro"><?php if ($f = c('ecosistema', 'comunidad_foto')) echo img($f, 'Comunidad MAP'); ?></div>
</section>

<!-- evolve -->
<section class="contenedor seccion--sin-top" id="evolve">
    <div class="bloque-color bloque-color--morado">
        <div class="bloque-color__txt">
            <span class="pill pill--blanca">evolve</span>
            <h2 class="titulo-lg"><?= ch('ecosistema', 'evolve_titulo') ?></h2>
            <?= cp('ecosistema', 'evolve_texto') ?>
            <div><a class="btn btn--lima" href="#conversemos" data-motivo="evolve"><?= ce('ecosistema', 'evolve_cta') ?></a></div>
        </div>
        <div class="bloque-color__foto"><?php if ($f = c('ecosistema', 'evolve_foto')) echo img($f, 'evolve'); ?></div>
    </div>
</section>

<!-- MAP Fund -->
<section class="contenedor seccion" id="map-fund">
    <div class="tarjeta tarjeta--grande tarjeta--giro">
        <h2 class="titulo-lg"><?= ch('ecosistema', 'fund_titulo') ?></h2>
        <?= cp('ecosistema', 'fund_texto') ?>
        <?php if ($u = c('ecosistema', 'fund_url')): ?>
            <div><a class="btn btn--azul" href="<?= e($u) ?>" target="_blank" rel="noopener"><?= ce('ecosistema', 'fund_cta') ?> →</a></div>
        <?php endif; ?>
    </div>
</section>

<!-- Field Visits -->
<section class="fondo-carbon" id="field-visits">
    <div class="contenedor seccion">
        <div class="grid-2 grid-2--abajo">
            <h2 class="titulo-lg"><?= ch('ecosistema', 'field_titulo') ?></h2>
            <div class="pila">
                <?= cp('ecosistema', 'field_texto') ?>
                <a class="enlace enlace--lima" href="/historias?tipo=field"><?= ce('ecosistema', 'field_cta') ?> →</a>
            </div>
        </div>
        <?php if ($visitas): ?><div class="grid-3"><?php foreach ($visitas as $h) echo tarjeta_historia($h); ?></div><?php endif; ?>
    </div>
</section>

<!-- Aliados -->
<?php if ($aliados): ?>
<section class="contenedor seccion" id="aliados">
    <h2 class="titulo-md"><?= ch('ecosistema', 'aliados_titulo') ?></h2>
    <ul class="aliados">
        <?php foreach ($aliados as $a): ?>
            <li>
                <a href="<?= e($a['url'] ?: '#') ?>"<?= $a['url'] ? ' target="_blank" rel="noopener"' : '' ?>>
                    <span class="logo-caja"><?= $a['logo'] ? img($a['logo'], $a['nombre']) : e($a['nombre']) ?></span>
                    <?php if ($a['rol']): ?><span class="aliados__rol"><?= e($a['rol']) ?></span><?php endif; ?>
                </a>
            </li>
        <?php endforeach; ?>
    </ul>
</section>
<?php endif; ?>

<!-- Formulario de alianzas -->
<section class="fondo-lima" id="conversemos">
    <div class="contenedor seccion grid-2">
        <div class="pila">
            <h2 class="titulo-lg"><?= ch('ecosistema', 'form_titulo') ?></h2>
            <?= cp('ecosistema', 'form_texto') ?>
        </div>
        <?= form_contacto('alianza', c('ecosistema', 'form_cta'), ['Proveeduría con impacto', 'Economía circular', 'Cadenas productivas inclusivas', 'evolve', 'Field Visits', 'Otra colaboración']) ?>
    </div>
</section>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
