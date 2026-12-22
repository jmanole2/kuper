<?php
/**
 * MAP · SEO: title, description, canonical, Open Graph, Twitter y JSON-LD.
 *
 * Antes de cargarlo, la página define:
 *   $pagina = 'inicio';                 // clave en config/contenidos.php (toma seo_titulo, seo_descripcion, seo_imagen)
 *   $seo = [                            // todo opcional; reemplaza lo de $pagina
 *     'titulo' => '', 'descripcion' => '', 'imagen' => '', 'canonical' => '/ruta',
 *     'tipo' => 'website'|'article', 'noindex' => false,
 *     'migas' => [['Inicio', '/'], ['Convocatoria', '/convocatoria']],
 *     'schema' => [ ...objetos JSON-LD adicionales... ],
 *     'publicado' => 'AAAA-MM-DD', 'modificado' => 'AAAA-MM-DD',
 *   ];
 */

$seo = $seo ?? [];
$pagina = $pagina ?? 'inicio';

$seo_titulo = plano($seo['titulo'] ?? c($pagina, 'seo_titulo'));
if ($seo_titulo === '') $seo_titulo = 'MAP';
if (!preg_match('/\bMAP\b/u', $seo_titulo)) $seo_titulo .= ' | MAP';

$seo_desc  = recorta($seo['descripcion'] ?? c($pagina, 'seo_descripcion'), 160);
$seo_canon = url($seo['canonical'] ?? ruta_actual());
$seo_img   = $seo['imagen'] ?? (c($pagina, 'seo_imagen') ?: c('inicio', 'seo_imagen'));
$seo_img   = $seo_img ? url(media($seo_img)) : url('/assets/img/og-map.png');
$seo_tipo  = $seo['tipo'] ?? 'website';
$seo_robots = (!empty($seo['noindex']) || ENTORNO !== 'produccion') ? 'noindex, follow' : 'index, follow, max-image-preview:large';

// Organización (todas las páginas)
$redes = array_values(array_filter([ajuste('red_instagram'), ajuste('red_linkedin'), ajuste('red_facebook'), ajuste('red_youtube'), ajuste('red_spotify')]));
$ld = [[
    '@context' => 'https://schema.org',
    '@type' => 'Organization',
    '@id' => url('/#organizacion'),
    'name' => 'Mexico Accelerator Programme (MAP)',
    'alternateName' => 'MAP',
    'url' => url('/'),
    'logo' => url(media(c('global', 'logo'), '/assets/img/logo-map-principal.png')),
    'slogan' => plano(c('global', 'claim')),
    'description' => plano(c('inicio', 'seo_descripcion')),
    'areaServed' => 'MX',
    'parentOrganization' => ['@type' => 'Organization', 'name' => 'New Ventures', 'url' => 'https://nvgroup.org'],
    'sameAs' => $redes,
]];

if (ruta_actual() === '/') {
    $ld[] = ['@context' => 'https://schema.org', '@type' => 'WebSite', '@id' => url('/#sitio'),
        'url' => url('/'), 'name' => 'MAP', 'inLanguage' => 'es-MX', 'publisher' => ['@id' => url('/#organizacion')]];
}

if (!empty($seo['migas'])) {
    $migas_ld = [];
    foreach ($seo['migas'] as $i => [$nombre, $ruta]) {
        $migas_ld[] = ['@type' => 'ListItem', 'position' => $i + 1, 'name' => plano($nombre), 'item' => url($ruta)];
    }
    $ld[] = ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => $migas_ld];
}
foreach ($seo['schema'] ?? [] as $extra) $ld[] = $extra;
?>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= e($seo_titulo) ?></title>
    <meta name="description" content="<?= e($seo_desc) ?>">
    <meta name="robots" content="<?= $seo_robots ?>">
    <link rel="canonical" href="<?= e($seo_canon) ?>">
    <meta name="theme-color" content="#265BF6">
<?php if ($v = ajuste('gsc_verificacion')): ?>
    <meta name="google-site-verification" content="<?= e($v) ?>">
<?php endif; ?>

    <!-- Open Graph / redes -->
    <meta property="og:locale" content="es_MX">
    <meta property="og:type" content="<?= e($seo_tipo) ?>">
    <meta property="og:site_name" content="MAP · Mexico Accelerator Programme">
    <meta property="og:title" content="<?= e($seo_titulo) ?>">
    <meta property="og:description" content="<?= e($seo_desc) ?>">
    <meta property="og:url" content="<?= e($seo_canon) ?>">
    <meta property="og:image" content="<?= e($seo_img) ?>">
    <meta property="og:image:alt" content="<?= e($seo_titulo) ?>">
<?php if (!empty($seo['publicado'])): ?>
    <meta property="article:published_time" content="<?= e($seo['publicado']) ?>">
<?php endif; ?>
<?php if (!empty($seo['modificado'])): ?>
    <meta property="article:modified_time" content="<?= e($seo['modificado']) ?>">
<?php endif; ?>
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="<?= e($seo_titulo) ?>">
    <meta name="twitter:description" content="<?= e($seo_desc) ?>">
    <meta name="twitter:image" content="<?= e($seo_img) ?>">

    <!-- Iconos -->
    <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">

    <!-- Datos estructurados -->
    <script type="application/ld+json"><?= json_encode(count($ld) === 1 ? $ld[0] : $ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) ?></script>
