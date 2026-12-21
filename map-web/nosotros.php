<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'nosotros';
$seo = ['migas' => [['Inicio', '/'], ['Nosotros', '/nosotros']]];

$equipo = filas('SELECT * FROM equipo WHERE publicado = 1 ORDER BY FIELD(tipo, "Equipo MAP", "Lead Mentors", "Thought Partners", "Especialistas"), orden, nombre');
$grupos = [];
foreach ($equipo as $p) $grupos[$p['tipo']][] = $p;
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

<?= cabecera_pagina('nosotros', $seo['migas'], 'azul', c('nosotros', 'foto') ?: null) ?>

<section class="contenedor seccion grid-2">
    <div class="pila">
        <h2 class="titulo-md"><?= ch('nosotros', 'prop_titulo') ?></h2>
        <?= cp('nosotros', 'prop_texto') ?>
    </div>
    <div class="tarjeta tarjeta--giro">
        <h2 class="titulo-sm"><?= ch('nosotros', 'como_titulo') ?></h2>
        <?= cp('nosotros', 'como_texto') ?>
        <div><a class="btn btn--azul" href="/plataforma"><?= ce('nosotros', 'como_cta') ?> →</a></div>
    </div>
</section>

<section class="fondo-blanco">
    <div class="contenedor seccion">
        <h2 class="titulo-lg"><?= ch('nosotros', 'alianza_titulo') ?></h2>
        <?= cp('nosotros', 'alianza_intro', 'lead') ?>
        <div class="grid-3">
            <?php foreach (c('nosotros', 'alianza') as $a): ?>
                <article class="tarjeta tarjeta--gris">
                    <h3 class="titulo-xs"><?= e($a['nombre']) ?></h3>
                    <?= parrafos($a['texto']) ?>
                    <?php if ($a['url'] && $a['enlace']): ?>
                        <a class="enlace" href="<?= e($a['url']) ?>" target="_blank" rel="noopener"><?= e($a['enlace']) ?> →</a>
                    <?php endif; ?>
                </article>
            <?php endforeach; ?>
        </div>
    </div>
</section>

<section class="fondo-carbon">
    <div class="contenedor seccion grid-2 grid-2--abajo">
        <h2 class="titulo-lg"><?= ch('nosotros', 'gen_titulo') ?></h2>
        <div class="pila">
            <?= cp('nosotros', 'gen_texto') ?>
            <a class="enlace enlace--lima" href="/impacto"><?= ce('nosotros', 'gen_cta') ?> →</a>
        </div>
    </div>
</section>

<section class="contenedor seccion">
    <h2 class="titulo-lg"><?= ch('nosotros', 'equipo_titulo') ?></h2>
    <?= cp('nosotros', 'equipo_texto', 'lead') ?>
    <?php foreach ($grupos as $grupo => $personas): ?>
        <h3 class="titulo-sm"><?= e($grupo) ?></h3>
        <div class="grid-4 equipo">
            <?php foreach ($personas as $p): ?>
                <article class="persona">
                    <span class="persona__foto"><?= $p['foto'] ? img($p['foto'], $p['nombre']) : '<span aria-hidden="true">' . e(mb_substr($p['nombre'], 0, 1)) . '</span>' ?></span>
                    <strong><?= e($p['nombre']) ?></strong>
                    <span class="persona__rol"><?= e($p['rol']) ?></span>
                    <?php if ($p['semblanza']): ?><details><summary>Semblanza</summary><?= parrafos($p['semblanza']) ?></details><?php endif; ?>
                    <?php if ($p['linkedin']): ?><a href="<?= e($p['linkedin']) ?>" target="_blank" rel="noopener">LinkedIn</a><?php endif; ?>
                </article>
            <?php endforeach; ?>
        </div>
    <?php endforeach; ?>
</section>

<?= bloque_newsletter() ?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
