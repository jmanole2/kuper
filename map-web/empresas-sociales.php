<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'empresas';

// ---------- Filtros ----------
$f = [
    'generacion' => (int)($_GET['generacion'] ?? 0),
    'estado'     => trim((string)($_GET['estado'] ?? '')),
    'ambito'     => trim((string)($_GET['ambito'] ?? '')),
    'sector'     => trim((string)($_GET['sector'] ?? '')),
    'q'          => trim(mb_substr((string)($_GET['q'] ?? ''), 0, 80)),
];
$where = ['publicado = 1'];
$params = [];
if ($f['generacion']) { $where[] = 'generacion = ?'; $params[] = $f['generacion']; }
if ($f['estado'] !== '') { $where[] = 'estado = ?'; $params[] = $f['estado']; }
if ($f['sector'] !== '') { $where[] = 'sector = ?'; $params[] = $f['sector']; }
if ($f['ambito'] !== '') { $where[] = '(ambito = ? OR FIND_IN_SET(?, ambitos_otros))'; array_push($params, $f['ambito'], $f['ambito']); }
if ($f['q'] !== '') { $where[] = '(nombre LIKE ? OR descripcion LIKE ?)'; $like = '%' . $f['q'] . '%'; array_push($params, $like, $like); }
$sqlWhere = implode(' AND ', $where);

$porPagina = 24;
$total = (int)valor("SELECT COUNT(*) FROM empresas WHERE $sqlWhere", $params);
$paginas = max(1, (int)ceil($total / $porPagina));
$pag = min($paginas, max(1, (int)($_GET['pagina'] ?? 1)));
$empresas = filas("SELECT * FROM empresas WHERE $sqlWhere ORDER BY generacion DESC, orden ASC, nombre ASC LIMIT $porPagina OFFSET " . (($pag - 1) * $porPagina), $params);

// Opciones de filtros a partir de lo publicado
$opGen    = array_column(filas('SELECT DISTINCT generacion FROM empresas WHERE publicado = 1 AND generacion IS NOT NULL ORDER BY generacion'), 'generacion');
$opEstado = array_column(filas('SELECT DISTINCT estado FROM empresas WHERE publicado = 1 AND estado <> "" ORDER BY estado'), 'estado');
$opSector = array_column(filas('SELECT DISTINCT sector FROM empresas WHERE publicado = 1 AND sector <> "" ORDER BY sector'), 'sector');

$filtrado = array_filter($f);
$qs = fn(array $extra) => '?' . http_build_query(array_filter(array_merge($f, $extra)));

$seo = [
    'canonical' => '/empresas-sociales' . ($pag > 1 && !$filtrado ? '?pagina=' . $pag : ''),
    'noindex'   => (bool)$filtrado,
    'migas'     => [['Inicio', '/'], ['Empresas sociales', '/empresas-sociales']],
];
if ($empresas) {
    $seo['schema'][] = ['@context' => 'https://schema.org', '@type' => 'ItemList', 'name' => 'Directorio de empresas sociales MAP',
        'itemListElement' => array_map(fn($e, $i) => ['@type' => 'ListItem', 'position' => $i + 1, 'url' => url('/empresas-sociales/' . $e['slug']), 'name' => $e['nombre']], $empresas, array_keys($empresas))];
}
?>
<!DOCTYPE html>
<html lang="es-MX">
<head>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/seo.php'; ?>
<?php if ($pag > 1): ?><link rel="prev" href="<?= e($qs(['pagina' => $pag - 1])) ?>"><?php endif; ?>
<?php if ($pag < $paginas): ?><link rel="next" href="<?= e($qs(['pagina' => $pag + 1])) ?>"><?php endif; ?>
    <!-- Styles & JS -->
    <?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/ss.php'; ?>
</head>
<body>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/header.php'; ?>

<?= cabecera_pagina('empresas', $seo['migas'], 'carbon') ?>

<section class="contenedor seccion">
    <h2 class="titulo-md"><?= ch('empresas', 'amb_titulo') ?></h2>
    <div class="grid-3">
        <?php foreach (c('empresas', 'ambitos') as $i => $a): ?>
            <a class="tarjeta-color tarjeta-color--<?= ['lima', 'naranja', 'blanca'][$i % 3] ?>" href="/empresas-sociales?ambito=<?= urlencode($a['titulo']) ?>#directorio">
                <strong><?= e($a['titulo']) ?></strong>
                <span><?= e($a['texto']) ?></span>
            </a>
        <?php endforeach; ?>
    </div>
    <p class="nota"><?= ce('empresas', 'amb_nota') ?></p>
</section>

<section class="fondo-blanco" id="directorio">
    <div class="contenedor seccion">
        <h2 class="titulo-lg"><?= ch('empresas', 'dir_titulo') ?></h2>

        <form class="filtros" method="get" action="/empresas-sociales#directorio" role="search" data-filtros>
            <label>Buscar<input type="search" name="q" value="<?= e($f['q']) ?>" placeholder="Nombre de la empresa"></label>
            <label>Generación
                <select name="generacion"><option value="">Todas</option>
                    <?php foreach ($opGen as $g): ?><option value="<?= (int)$g ?>"<?= $f['generacion'] == $g ? ' selected' : '' ?>><?= (int)$g ?>ª generación</option><?php endforeach; ?>
                </select>
            </label>
            <label>Territorio
                <select name="estado"><option value="">Todos</option>
                    <?php foreach ($opEstado as $o): ?><option<?= $f['estado'] === $o ? ' selected' : '' ?>><?= e($o) ?></option><?php endforeach; ?>
                </select>
            </label>
            <label>Ámbito de impacto
                <select name="ambito"><option value="">Todos</option>
                    <?php foreach (AMBITOS as $o): ?><option<?= $f['ambito'] === $o ? ' selected' : '' ?>><?= e($o) ?></option><?php endforeach; ?>
                </select>
            </label>
            <?php if ($opSector): ?>
            <label>Sector
                <select name="sector"><option value="">Todos</option>
                    <?php foreach ($opSector as $o): ?><option<?= $f['sector'] === $o ? ' selected' : '' ?>><?= e($o) ?></option><?php endforeach; ?>
                </select>
            </label>
            <?php endif; ?>
            <div class="filtros__acciones">
                <button class="btn btn--carbon" type="submit">Filtrar</button>
                <?php if ($filtrado): ?><a class="enlace" href="/empresas-sociales#directorio">Ver todas</a><?php endif; ?>
            </div>
        </form>

        <p class="conteo" role="status"><?= $total ?> <?= $total === 1 ? 'empresa social' : 'empresas sociales' ?></p>

        <?php if ($empresas): ?>
            <div class="grid-4 grid-tarjetas">
                <?php foreach ($empresas as $i => $emp) echo tarjeta_empresa($emp, $i); ?>
            </div>
        <?php else: ?>
            <p class="vacio"><?= ce('empresas', 'dir_vacio') ?></p>
        <?php endif; ?>

        <?php if ($paginas > 1): ?>
            <nav class="paginacion" aria-label="Páginas">
                <?php for ($p = 1; $p <= $paginas; $p++): ?>
                    <a href="<?= e($qs(['pagina' => $p])) ?>#directorio"<?= $p === $pag ? ' aria-current="page"' : '' ?>><?= $p ?></a>
                <?php endfor; ?>
            </nav>
        <?php endif; ?>
    </div>
</section>

<section class="contenedor seccion">
    <div class="bloque-color bloque-color--lima bloque-color--solo">
        <div class="bloque-color__txt">
            <h2 class="titulo-lg"><?= ch('empresas', 'com_titulo') ?></h2>
            <?= cp('empresas', 'com_texto') ?>
            <div><a class="btn btn--carbon" href="/ecosistema#comunidad-map"><?= ce('empresas', 'com_cta') ?> →</a></div>
        </div>
    </div>
</section>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
