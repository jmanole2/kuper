<?php
/**
 * MAP · Encabezado y menú principal.
 */
$menu = [
    '/nosotros'          => 'Nosotros',
    '/plataforma'        => 'Nuestra plataforma',
    '/empresas-sociales' => 'Empresas sociales',
    '/ecosistema'        => 'Ecosistema y alianzas',
    '/impacto'           => 'Impacto',
    '/historias'         => 'MAP en movimiento',
];
$actual = ruta_actual();
$logo = c('global', 'logo');
?>
<a class="saltar" href="#contenido">Saltar al contenido</a>
<header class="cab" id="cab">
    <div class="cab__in">
        <a class="cab__logo" href="/" aria-label="MAP · Inicio">
            <?php if ($logo): ?>
                <img src="<?= e(media($logo)) ?>" alt="MAP · Mexico Accelerator Programme" width="120" height="44">
            <?php else: ?>
                <img src="/assets/img/logo-map.webp" alt="MAP · Mexico Accelerator Programme" width="360" height="205">
            <?php endif; ?>
        </a>
        <button class="cab__toggle" type="button" aria-expanded="false" aria-controls="menu-principal">
            <span class="cab__toggle-barras" aria-hidden="true"></span><span class="sr">Menú</span>
        </button>
        <nav class="cab__nav" id="menu-principal" aria-label="Principal">
            <ul>
                <?php foreach ($menu as $ruta => $nombre):
                    $activo = $actual === $ruta || str_starts_with($actual, $ruta . '/'); ?>
                    <li><a href="<?= $ruta ?>"<?= $activo ? ' aria-current="page"' : '' ?>><?= e($nombre) ?></a></li>
                <?php endforeach; ?>
            </ul>
            <a class="btn btn--lima cab__cta" href="/convocatoria"<?= $actual === '/convocatoria' ? ' aria-current="page"' : '' ?>><?= ce('global', 'menu_cta') ?></a>
        </nav>
    </div>
</header>
<main id="contenido">
