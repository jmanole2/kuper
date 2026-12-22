<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'galeria';

// Enlace a la ficha: por empresa_id o, si no hay, por nombre igual al del directorio.
$items = filas('SELECT g.*, COALESCE(e1.slug, e2.slug) AS ficha_slug
    FROM galeria g
    LEFT JOIN empresas e1 ON e1.id = g.empresa_id AND e1.publicado = 1
    LEFT JOIN empresas e2 ON g.empresa_id IS NULL AND e2.nombre = g.empresa AND e2.publicado = 1
    WHERE g.publicado = 1 ORDER BY g.orden ASC, g.id ASC');
foreach ($items as &$g) $g['ficha'] = $g['ficha_slug'] ? '/empresas-sociales/' . $g['ficha_slug'] : '';
unset($g);

$empresas = [];
foreach ($items as $g) if ($g['empresa'] !== '') $empresas[slugify($g['empresa'])] = $g['empresa'];

$migas = [['Inicio', '/'], ['MAP en movimiento', '/historias'], ['Galería', '/galeria']];
$portada = c('galeria', 'sticker_portada');

// JSON-LD ImageGallery (seo.php lo imprime desde $seo['schema']).
$seo = [
    'migas' => $migas,
    'canonical' => '/galeria',
    'imagen' => $items ? $items[0]['imagen'] : null,
    'schema' => [[
        '@context' => 'https://schema.org',
        '@type' => 'ImageGallery',
        'name' => plano(c('galeria', 'h1')),
        'description' => c('galeria', 'seo_descripcion'),
        'url' => url('/galeria'),
        'image' => array_map(fn($g) => [
            '@type' => 'ImageObject',
            'contentUrl' => url(media($g['imagen'])),
            'caption' => trim($g['titulo'] . ($g['empresa'] ? ' · ' . $g['empresa'] : '')),
        ], array_slice($items, 0, 60)),
    ]],
];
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

<section class="cabecera cabecera--carbon gal-cab">
    <div class="contenedor cabecera__in">
        <?= migas($migas) ?>
        <h1 class="titulo-xl"><?= ch('galeria', 'h1') ?></h1>
        <?= cp('galeria', 'intro', 'lead') ?>
    </div>
    <?php if ($portada): ?>
        <div class="gal-cab__sticker stk stk--anim" style="<?= sticker_vars(7) ?>" aria-hidden="true"><?= img($portada, '', 'stk__img', false) ?></div>
    <?php endif; ?>
</section>

<section class="contenedor seccion">
    <?php if (count($empresas) > 1): ?>
        <nav class="chips" aria-label="Filtrar por empresa" data-filtro-galeria>
            <button type="button" aria-pressed="true" data-filtro="">Todas</button>
            <?php foreach ($empresas as $k => $nombre): ?>
                <button type="button" aria-pressed="false" data-filtro="<?= e($k) ?>"><?= e($nombre) ?></button>
            <?php endforeach; ?>
        </nav>
    <?php endif; ?>

    <?php if ($items): ?>
        <div class="galeria" data-galeria>
            <?php foreach ($items as $g) echo sticker_galeria($g); ?>
        </div>
    <?php else: ?>
        <p class="vacio">Muy pronto publicaremos imágenes en esta sección.</p>
    <?php endif; ?>
</section>

<dialog class="visor" data-visor-dialogo aria-label="Imagen ampliada">
    <button type="button" class="visor__cerrar" data-visor-cerrar aria-label="Cerrar">×</button>
    <button type="button" class="visor__nav visor__nav--ant" data-visor-ant aria-label="Anterior">←</button>
    <figure class="visor__fig">
        <img src="" alt="" data-visor-img>
        <figcaption>
            <strong data-visor-empresa></strong>
            <span data-visor-titulo></span>
            <a class="enlace enlace--lima" href="#" data-visor-ficha hidden>Ver ficha de la empresa →</a>
        </figcaption>
    </figure>
    <button type="button" class="visor__nav visor__nav--sig" data-visor-sig aria-label="Siguiente">→</button>
</dialog>

<?= banner_convocatoria() ?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
