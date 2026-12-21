<?php
/**
 * Detalle de contenido: /historias/{slug}
 */
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$h = fila('SELECT * FROM historias WHERE slug = ? AND publicado = 1', [(string)($_GET['slug'] ?? '')]);
if (!$h) no_encontrado();

$pagina = 'historias';
$emp = $h['empresa_id'] ? fila('SELECT * FROM empresas WHERE id = ? AND publicado = 1', [$h['empresa_id']]) : null;
$mas = filas('SELECT * FROM historias WHERE publicado = 1 AND id <> ? ORDER BY (tipo = ?) DESC, fecha DESC LIMIT 3', [$h['id'], $h['tipo']]);
$tipoNombre = TIPOS_HISTORIA[$h['tipo']] ?? 'Historia';
$yt = youtube_id($h['video']);

$seo = [
    'titulo'      => $h['titulo'],
    'descripcion' => $h['resumen'] ?: recorta($h['cuerpo'] ?? ''),
    'imagen'      => $h['imagen'] ?: ($yt ? 'https://i.ytimg.com/vi/' . $yt . '/maxresdefault.jpg' : null),
    'canonical'   => '/historias/' . $h['slug'],
    'tipo'        => 'article',
    'publicado'   => $h['fecha'] ? date('c', strtotime($h['fecha'])) : null,
    'modificado'  => date('c', strtotime($h['actualizado'])),
    'migas'       => [['Inicio', '/'], ['MAP en movimiento', '/historias'], [$tipoNombre, '/historias?tipo=' . $h['tipo']], [$h['titulo'], '/historias/' . $h['slug']]],
];
$art = [
    '@context' => 'https://schema.org',
    '@type' => $yt ? 'VideoObject' : ($h['tipo'] === 'podcast' ? 'PodcastEpisode' : 'Article'),
    'name' => $h['titulo'], 'headline' => $h['titulo'],
    'description' => $seo['descripcion'],
    'datePublished' => $seo['publicado'], 'dateModified' => $seo['modificado'],
    'publisher' => ['@id' => url('/#organizacion')],
    'mainEntityOfPage' => url($seo['canonical']),
];
if ($seo['imagen']) $art['image'] = preg_match('#^https?://#', $seo['imagen']) ? $seo['imagen'] : url(media($seo['imagen']));
if ($yt) { $art['thumbnailUrl'] = 'https://i.ytimg.com/vi/' . $yt . '/hqdefault.jpg'; $art['uploadDate'] = $seo['publicado'] ?: $seo['modificado']; $art['embedUrl'] = 'https://www.youtube-nocookie.com/embed/' . $yt; }
$seo['schema'] = [array_filter($art)];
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

<article class="articulo">
    <header class="contenedor contenedor--texto articulo__cab">
        <?= migas($seo['migas']) ?>
        <span class="pill pill--rosa"><?= e($tipoNombre) ?></span>
        <h1 class="titulo-lg"><?= e($h['titulo']) ?></h1>
        <p class="articulo__meta">
            <?php if ($h['fecha']): ?><time datetime="<?= e($h['fecha']) ?>"><?= e(fecha_corta($h['fecha'])) ?></time><?php endif; ?>
            <?php if ($h['medio']): ?> · <?= e($h['medio']) ?><?php endif; ?>
            <?php if ($h['episodio']): ?> · Episodio <?= e($h['episodio']) ?><?php endif; ?>
        </p>
        <?php if ($h['resumen']): ?><p class="lead"><?= e($h['resumen']) ?></p><?php endif; ?>
    </header>

    <div class="contenedor contenedor--texto articulo__cuerpo">
        <?php if ($yt): ?>
            <?= video_youtube($h['video'], $h['titulo']) ?>
        <?php elseif ($h['imagen']): ?>
            <figure class="articulo__foto"><?= img($h['imagen'], $h['titulo'], '', false) ?></figure>
        <?php endif; ?>

        <?= parrafos($h['cuerpo'] ?? '') ?>

        <?php if ($h['audio_url']): ?>
            <p><a class="btn btn--azul btn--xl" href="<?= e($h['audio_url']) ?>" target="_blank" rel="noopener">Escuchar el episodio →</a></p>
        <?php endif; ?>
        <?php if ($h['enlace_externo']): ?>
            <p><a class="btn btn--azul" href="<?= e($h['enlace_externo']) ?>" target="_blank" rel="noopener">Ver nota completa<?= $h['medio'] ? ' en ' . e($h['medio']) : '' ?> →</a></p>
        <?php endif; ?>

        <?php if ($emp): ?>
            <aside class="tarjeta tarjeta--lima articulo__emp">
                <span class="etiqueta-mini">Empresa social</span>
                <strong class="titulo-xs"><?= e($emp['nombre']) ?></strong>
                <?php if ($emp['descripcion']): ?><p><?= e($emp['descripcion']) ?></p><?php endif; ?>
                <a class="enlace" href="/empresas-sociales/<?= e($emp['slug']) ?>">Ver ficha →</a>
            </aside>
        <?php endif; ?>
    </div>
</article>

<?php if ($mas): ?>
<section class="fondo-blanco">
    <div class="contenedor seccion">
        <div class="cabecera-seccion">
            <h2 class="titulo-md">Sigue explorando</h2>
            <a class="enlace" href="/historias">MAP en movimiento →</a>
        </div>
        <div class="grid-3"><?php foreach ($mas as $m) echo tarjeta_historia($m); ?></div>
    </div>
</section>
<?php endif; ?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
