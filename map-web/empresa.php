<?php
/**
 * Ficha individual: /empresas-sociales/{slug}
 */
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$slug = (string)($_GET['slug'] ?? '');
$emp = fila('SELECT * FROM empresas WHERE slug = ? AND publicado = 1', [$slug]);
if (!$emp) no_encontrado();

$pagina = 'empresas';
$relacionadas = filas('SELECT * FROM historias WHERE publicado = 1 AND empresa_id = ? ORDER BY fecha DESC LIMIT 6', [$emp['id']]);
$otras = filas('SELECT * FROM empresas WHERE publicado = 1 AND id <> ? AND (ambito = ? OR generacion = ?) ORDER BY RAND() LIMIT 4', [$emp['id'], $emp['ambito'], $emp['generacion']]);
$ambitos = array_values(array_unique(array_filter(array_merge([$emp['ambito']], explode(',', $emp['ambitos_otros'])))));
$foto = $emp['foto'] && $emp['foto_autorizada'] ? $emp['foto'] : '';

$seo = [
    'titulo'      => $emp['nombre'] . ' · Empresa social',
    'descripcion' => $emp['descripcion'] ?: recorta($emp['solucion'] ?? ''),
    'imagen'      => $foto ?: ($emp['logo'] ?: null),
    'canonical'   => '/empresas-sociales/' . $emp['slug'],
    'migas'       => [['Inicio', '/'], ['Empresas sociales', '/empresas-sociales'], [$emp['nombre'], '/empresas-sociales/' . $emp['slug']]],
    'modificado'  => date('c', strtotime($emp['actualizado'])),
    'schema'      => [array_filter([
        '@context' => 'https://schema.org', '@type' => 'Organization',
        'name' => $emp['nombre'], 'description' => $emp['descripcion'],
        'url' => $emp['sitio'] ?: null,
        'logo' => $emp['logo'] ? url(media($emp['logo'])) : null,
        'address' => $emp['estado'] ? ['@type' => 'PostalAddress', 'addressRegion' => $emp['estado'], 'addressCountry' => 'MX'] : null,
        'memberOf' => ['@id' => url('/#organizacion')],
    ])],
];
$bloques = [
    'reto'          => 'Reto social o socioambiental',
    'solucion'      => 'Solución y modelo de negocio',
    'beneficiarios' => 'Personas o comunidades beneficiarias',
    'trayectoria'   => 'Trayectoria MAP',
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

<article>
    <header class="ficha-cab">
        <div class="contenedor ficha-cab__in">
            <?= migas($seo['migas']) ?>
            <div class="ficha-cab__grid">
                <div class="pila">
                    <div class="pills">
                        <?php foreach ($ambitos as $a): ?><span class="pill pill--<?= color_ambito($a) ?>"><?= e($a) ?></span><?php endforeach; ?>
                    </div>
                    <h1 class="titulo-xl"><?= e($emp['nombre']) ?></h1>
                    <?php if ($emp['descripcion']): ?><p class="lead"><?= e($emp['descripcion']) ?></p><?php endif; ?>
                    <dl class="ficha-datos">
                        <?php if ($emp['generacion']): ?><div><dt>Generación</dt><dd><?= (int)$emp['generacion'] ?>ª</dd></div><?php endif; ?>
                        <?php if ($emp['estado']): ?><div><dt>Territorio</dt><dd><?= e($emp['estado']) ?></dd></div><?php endif; ?>
                        <?php if ($emp['sector']): ?><div><dt>Sector</dt><dd><?= e($emp['sector']) ?></dd></div><?php endif; ?>
                    </dl>
                </div>
                <div class="ficha-cab__media">
                    <?php if ($foto): ?><?= img($foto, $emp['nombre'], 'ficha-foto', false) ?><?php endif; ?>
                    <?php if ($emp['logo']): ?><span class="ficha-logo"><?= img($emp['logo'], 'Logo de ' . $emp['nombre'], '', false) ?></span><?php endif; ?>
                </div>
            </div>
        </div>
    </header>

    <div class="contenedor seccion ficha-cuerpo">
        <div class="ficha-cuerpo__main">
            <?php foreach ($bloques as $campo => $titulo): if (!trim((string)$emp[$campo])) continue; ?>
                <section class="ficha-bloque">
                    <h2 class="titulo-sm"><?= e($titulo) ?></h2>
                    <?= parrafos($emp[$campo]) ?>
                </section>
            <?php endforeach; ?>

            <?php if ($emp['video']): ?>
                <section class="ficha-bloque">
                    <h2 class="titulo-sm">Video</h2>
                    <?= video_youtube($emp['video'], $emp['nombre']) ?>
                </section>
            <?php endif; ?>
        </div>

        <aside class="ficha-cuerpo__lado">
            <?php if (trim((string)$emp['evidencia'])): ?>
                <div class="tarjeta tarjeta--lima">
                    <span class="etiqueta-mini">Evidencia de impacto</span>
                    <?= parrafos($emp['evidencia']) ?>
                    <?php if ($emp['evidencia_fecha'] || $emp['evidencia_fuente']): ?>
                        <p class="nota"><?= e(trim($emp['evidencia_fecha'] . ' · ' . $emp['evidencia_fuente'], ' ·')) ?></p>
                    <?php endif; ?>
                </div>
            <?php endif; ?>
            <?php if ($emp['sitio'] || $emp['contacto']): ?>
                <div class="tarjeta">
                    <span class="etiqueta-mini">Colabora con <?= e($emp['nombre']) ?></span>
                    <?php if ($emp['sitio']): ?><a class="btn btn--azul" href="<?= e($emp['sitio']) ?>" target="_blank" rel="noopener">Sitio oficial →</a><?php endif; ?>
                    <?php if ($emp['contacto']):
                        $esMail = filter_var($emp['contacto'], FILTER_VALIDATE_EMAIL); ?>
                        <a class="enlace" href="<?= e($esMail ? 'mailto:' . $emp['contacto'] : $emp['contacto']) ?>"<?= $esMail ? '' : ' target="_blank" rel="noopener"' ?>>Contacto para colaboración →</a>
                    <?php endif; ?>
                </div>
            <?php endif; ?>
        </aside>
    </div>
</article>

<?php if ($relacionadas): ?>
<section class="fondo-blanco">
    <div class="contenedor seccion">
        <h2 class="titulo-md">Historias, videos y podcast</h2>
        <div class="grid-3"><?php foreach ($relacionadas as $h) echo tarjeta_historia($h); ?></div>
    </div>
</section>
<?php endif; ?>

<?php if ($otras): ?>
<section class="fondo-carbon">
    <div class="contenedor seccion">
        <div class="cabecera-seccion">
            <h2 class="titulo-md">Conoce otras empresas sociales</h2>
            <a class="enlace enlace--lima" href="/empresas-sociales">Ver directorio →</a>
        </div>
        <div class="grid-4 grid-tarjetas"><?php foreach ($otras as $i => $o) echo tarjeta_empresa($o, $i); ?></div>
    </div>
</section>
<?php endif; ?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
