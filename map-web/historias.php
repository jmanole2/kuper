<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'historias';
$tipo = (string)($_GET['tipo'] ?? '');
if ($tipo !== '' && !isset(TIPOS_HISTORIA[$tipo])) $tipo = '';

$categorias = [];
foreach (c('historias', 'categorias') as $cat) $categorias[$cat['clave']] = $cat;

$porPagina = 12;
$params = [];
$where = 'publicado = 1';
if ($tipo) { $where .= ' AND tipo = ?'; $params[] = $tipo; }
$total = (int)valor("SELECT COUNT(*) FROM historias WHERE $where", $params);
$paginas = max(1, (int)ceil($total / $porPagina));
$pag = min($paginas, max(1, (int)($_GET['pagina'] ?? 1)));
$items = filas("SELECT * FROM historias WHERE $where ORDER BY fecha DESC, id DESC LIMIT $porPagina OFFSET " . (($pag - 1) * $porPagina), $params);
$conteos = array_column(filas('SELECT tipo, COUNT(*) n FROM historias WHERE publicado = 1 GROUP BY tipo'), 'n', 'tipo');

$migas = [['Inicio', '/'], ['MAP en movimiento', '/historias']];
if ($tipo) $migas[] = [$categorias[$tipo]['titulo'] ?? TIPOS_HISTORIA[$tipo], '/historias?tipo=' . $tipo];
$seo = [
    'migas' => $migas,
    'canonical' => '/historias' . ($tipo ? '?tipo=' . $tipo : '') . ($pag > 1 ? ($tipo ? '&' : '?') . 'pagina=' . $pag : ''),
];
if ($tipo && isset($categorias[$tipo])) {
    $seo['titulo'] = $categorias[$tipo]['titulo'] . ' · MAP en movimiento';
    $seo['descripcion'] = $categorias[$tipo]['texto'];
}
$qs = fn(int $p) => '/historias?' . http_build_query(array_filter(['tipo' => $tipo, 'pagina' => $p > 1 ? $p : null]));
$prensaEmail = c('historias', 'prensa_email');
$kit = c('historias', 'prensa_kit');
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

<?= cabecera_pagina('historias', $migas, 'rosa') ?>

<section class="contenedor seccion">
    <nav class="chips" aria-label="Categorías">
        <a href="/historias"<?= !$tipo ? ' aria-current="page"' : '' ?>>Todo</a>
        <?php foreach ($categorias as $k => $cat): if (empty($conteos[$k])) continue; ?>
            <a href="/historias?tipo=<?= e($k) ?>"<?= $tipo === $k ? ' aria-current="page"' : '' ?>><?= e($cat['titulo']) ?></a>
        <?php endforeach; ?>
        <a href="/galeria">Galería</a>
    </nav>
    <?php if ($tipo && isset($categorias[$tipo])): ?><p class="lead"><?= e($categorias[$tipo]['texto']) ?></p><?php endif; ?>

    <?php if ($items): ?>
        <div class="grid-3"><?php foreach ($items as $h) echo tarjeta_historia($h); ?></div>
    <?php else: ?>
        <p class="vacio">Muy pronto publicaremos contenidos en esta sección.</p>
    <?php endif; ?>

    <?php if ($paginas > 1): ?>
        <nav class="paginacion" aria-label="Páginas">
            <?php for ($p = 1; $p <= $paginas; $p++): ?>
                <a href="<?= e($qs($p)) ?>"<?= $p === $pag ? ' aria-current="page"' : '' ?>><?= $p ?></a>
            <?php endfor; ?>
        </nav>
    <?php endif; ?>
</section>

<?php if (!$tipo): ?>
<section class="fondo-blanco">
    <div class="contenedor seccion">
        <div class="grid-4">
            <?php foreach ($categorias as $k => $cat): ?>
                <a class="tarjeta tarjeta--gris tarjeta--enlace" href="/historias?tipo=<?= e($k) ?>">
                    <strong class="titulo-xs"><?= e($cat['titulo']) ?></strong>
                    <span><?= e($cat['texto']) ?></span>
                </a>
            <?php endforeach; ?>
        </div>
    </div>
</section>
<?php endif; ?>

<section class="fondo-carbon" id="prensa">
    <div class="contenedor seccion grid-2">
        <div class="pila">
            <h2 class="titulo-lg"><?= ch('historias', 'prensa_titulo') ?></h2>
            <?= cp('historias', 'prensa_texto') ?>
        </div>
        <div class="pila pila--centro">
            <?php if ($kit): ?><a class="btn btn--lima btn--xl" href="<?= e(media($kit)) ?>" download><?= ce('historias', 'prensa_kit_cta') ?> ↓</a><?php endif; ?>
            <?php if ($prensaEmail): ?><a class="enlace enlace--lima" href="mailto:<?= e($prensaEmail) ?>"><?= e($prensaEmail) ?></a><?php endif; ?>
            <a class="enlace enlace--lima" href="/contacto?motivo=prensa">Escríbenos →</a>
        </div>
    </div>
</section>

<?= bloque_newsletter() ?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
