<?php
/**
 * MAP · Componentes reutilizables del sitio (tarjetas, banner, formularios).
 */

/** Tarjeta inclinada de empresa social (directorio, Inicio, ficha). */
function tarjeta_empresa(array $e, int $i = 0): string
{
    $giros = [-4, 2, -2, 4, -1, 3];
    $g = $giros[$i % count($giros)];
    $foto = $e['foto'] && $e['foto_autorizada'] ? $e['foto'] : '';
    ob_start(); ?>
    <a class="tarjeta-emp tilt" href="/empresas-sociales/<?= e($e['slug']) ?>" style="--giro: <?= $g ?>deg">
        <span class="tarjeta-emp__foto">
            <?php if ($foto): ?>
                <?= img($foto, $e['nombre']) ?>
            <?php elseif ($e['logo']): ?>
                <?= img($e['logo'], $e['nombre'], 'es-logo') ?>
            <?php else: ?>
                <span class="tarjeta-emp__inicial" aria-hidden="true"><?= e(mb_substr($e['nombre'], 0, 1)) ?></span>
            <?php endif; ?>
        </span>
        <?php if ($e['ambito']): ?><span class="pill pill--<?= color_ambito($e['ambito']) ?>"><?= e($e['ambito']) ?></span><?php endif; ?>
        <strong class="tarjeta-emp__nombre"><?= e($e['nombre']) ?></strong>
        <span class="tarjeta-emp__meta"><?= $e['generacion'] ? 'Generación ' . (int)$e['generacion'] : '' ?><?= $e['generacion'] && $e['estado'] ? ' · ' : '' ?><?= e($e['estado']) ?></span>
    </a>
    <?php return ob_get_clean();
}

/** Tarjeta de contenido de MAP en movimiento. */
function tarjeta_historia(array $h): string
{
    $tipos = TIPOS_HISTORIA;
    $externo = $h['tipo'] === 'medios' && $h['enlace_externo'];
    $href = $externo ? $h['enlace_externo'] : '/historias/' . $h['slug'];
    $yt = youtube_id($h['video']);
    ob_start(); ?>
    <a class="tarjeta-hist" href="<?= e($href) ?>"<?= $externo ? ' target="_blank" rel="noopener"' : '' ?>>
        <span class="tarjeta-hist__media tarjeta-hist__media--<?= e($h['tipo']) ?>">
            <?php if ($h['imagen']): ?>
                <?= img($h['imagen'], $h['titulo']) ?>
            <?php elseif ($yt): ?>
                <img src="https://i.ytimg.com/vi/<?= e($yt) ?>/hqdefault.jpg" alt="<?= e($h['titulo']) ?>" loading="lazy" width="480" height="360">
            <?php elseif ($h['tipo'] === 'podcast'): ?>
                <span class="tarjeta-hist__pod">Podcast<?= $h['episodio'] ? '<br>Ep. ' . e($h['episodio']) : '' ?></span>
            <?php endif; ?>
            <?php if ($yt || $h['tipo'] === 'video'): ?><span class="play" aria-hidden="true"></span><?php endif; ?>
            <span class="pill pill--rosa tarjeta-hist__tipo"><?= e($tipos[$h['tipo']] ?? $h['tipo']) ?></span>
        </span>
        <span class="tarjeta-hist__meta"><?= e(fecha_corta($h['fecha'])) ?><?= $h['medio'] ? ' · ' . e($h['medio']) : '' ?></span>
        <strong class="tarjeta-hist__titulo"><?= e($h['titulo']) ?></strong>
    </a>
    <?php return ob_get_clean();
}

/** Lista de reportes con descarga. */
function lista_reportes(array $reportes): string
{
    ob_start(); ?>
    <ul class="reportes">
        <?php foreach ($reportes as $r):
            $href = $r['archivo'] ? media($r['archivo']) : $r['url'];
            if (!$href) continue; ?>
            <li>
                <a href="<?= e($href) ?>" target="_blank" rel="noopener">
                    <strong><?= e($r['titulo']) ?></strong>
                    <span class="reportes__meta"><?= e(trim(($r['fuente'] ?? '') . ($r['anio'] ? ' · ' . $r['anio'] : ''), ' ·')) ?></span>
                    <span class="reportes__ico"><?= $r['archivo'] ? 'PDF ↓' : 'Ver →' ?></span>
                </a>
            </li>
        <?php endforeach; ?>
    </ul>
    <?php return ob_get_clean();
}

/** Botón principal según el estado de la convocatoria. */
function boton_convocatoria(string $origen, string $clase = 'btn btn--lima btn--xl'): string
{
    $cv = convocatoria();
    $href = $cv['externo'] ? enlace_postulacion($cv['url'], $origen) : $cv['url'];
    return '<a class="' . e($clase) . '" href="' . e($href) . '"' . ($cv['externo'] ? ' target="_blank" rel="noopener"' : '')
        . ' data-evento="cta_convocatoria" data-origen="' . e($origen) . '">' . e($cv['cta']) . ' →</a>';
}

/** Banner azul de convocatoria (Inicio). */
function banner_convocatoria(): string
{
    $cv = convocatoria();
    ob_start(); ?>
    <section class="banner-conv" aria-label="Convocatoria">
        <div class="contenedor banner-conv__in">
            <span class="sticker sticker--rosa" aria-hidden="true"><?= e($cv['estado'] === 'abierta' ? c('inicio', 'banner_sticker') : $cv['sticker']) ?></span>
            <div class="banner-conv__txt">
                <strong><?= ch('inicio', 'banner_titulo') ?></strong>
                <span><?= e($cv['estado'] === 'abierta' ? c('inicio', 'banner_texto') : $cv['texto']) ?><?= $cv['fechas'] && in_array($cv['estado'], ['abierta', 'ultimos'], true) ? ' <b>' . e($cv['fechas']) . '</b>' : '' ?></span>
            </div>
            <a class="btn btn--lima" href="/convocatoria"><?= ce('inicio', 'banner_cta') ?></a>
        </div>
    </section>
    <?php return ob_get_clean();
}

/** Bloque de newsletter (franja lima). */
function bloque_newsletter(): string
{
    ob_start(); ?>
    <section class="newsletter" id="newsletter">
        <form class="contenedor newsletter__in" method="post" action="/api/form.php" data-form>
            <div class="newsletter__txt">
                <h2 class="titulo-md"><?= ch('global', 'nl_titulo') ?></h2>
                <p><?= ce('global', 'nl_texto') ?></p>
            </div>
            <div class="newsletter__campos">
                <input type="hidden" name="tipo" value="newsletter">
                <?= csrf_campo() . antispam_campos() ?>
                <label for="nl-email">Correo electrónico</label>
                <div class="fila-input">
                    <input id="nl-email" name="email" type="email" required autocomplete="email" placeholder="nombre@correo.com">
                    <button class="btn btn--carbon" type="submit"><?= ce('global', 'nl_cta') ?></button>
                </div>
                <label class="check"><input type="checkbox" name="acepto" value="1" required> Acepto el <a href="/aviso-de-privacidad">aviso de privacidad</a>.</label>
                <p class="form-msg" role="status" aria-live="polite" data-ok="<?= ce('global', 'nl_gracias') ?>" data-error="<?= ce('global', 'form_error') ?>"></p>
            </div>
        </form>
    </section>
    <?php return ob_get_clean();
}

/** Formulario de contacto / alianzas. */
function form_contacto(string $tipo = 'contacto', string $cta = 'Enviar mensaje', array $motivos = [], string $motivoFijo = ''): string
{
    ob_start(); ?>
    <form class="form" method="post" action="/api/form.php" data-form>
        <input type="hidden" name="tipo" value="<?= e($tipo) ?>">
        <?= csrf_campo() . antispam_campos() ?>
        <div class="form__grid">
            <label>Nombre<input name="nombre" required autocomplete="name" maxlength="150"></label>
            <label>Organización<input name="organizacion" autocomplete="organization" maxlength="150"></label>
            <label>Correo electrónico<input name="email" type="email" required autocomplete="email" maxlength="190"></label>
            <?php if ($motivos): ?>
                <label>Motivo de contacto
                    <select name="motivo" required>
                        <option value="">Elige una opción</option>
                        <?php foreach ($motivos as $m): ?><option><?= e($m) ?></option><?php endforeach; ?>
                    </select>
                </label>
            <?php else: ?>
                <input type="hidden" name="motivo" value="<?= e($motivoFijo) ?>">
            <?php endif; ?>
        </div>
        <label>Mensaje<textarea name="mensaje" rows="5" required maxlength="4000"></textarea></label>
        <label class="check"><input type="checkbox" name="acepto" value="1" required> Acepto el <a href="/aviso-de-privacidad">aviso de privacidad</a>.</label>
        <button class="btn btn--carbon btn--xl" type="submit"><?= e($cta) ?></button>
        <p class="form-msg" role="status" aria-live="polite" data-ok="<?= ce('global', 'form_gracias') ?>" data-error="<?= ce('global', 'form_error') ?>"></p>
    </form>
    <?php return ob_get_clean();
}

/** Encabezado de página interior. */
function cabecera_pagina(string $pagina, array $migas, string $color = 'azul', ?string $foto = null): string
{
    ob_start(); ?>
    <section class="cabecera cabecera--<?= e($color) ?>">
        <div class="contenedor cabecera__in">
            <?= migas($migas) ?>
            <h1 class="titulo-xl"><?= ch($pagina, 'h1') ?></h1>
            <?= cp($pagina, 'intro', 'lead') ?>
        </div>
        <?php if ($foto): ?><div class="cabecera__foto"><?= img($foto, plano(c($pagina, 'h1')), '', false) ?></div><?php endif; ?>
    </section>
    <?php return ob_get_clean();
}

/** Migas de pan visibles (el JSON-LD lo pone seo.php). */
function migas(array $migas): string
{
    $out = '<nav class="migas" aria-label="Migas de pan"><ol>';
    $n = count($migas);
    foreach ($migas as $i => [$nombre, $ruta]) {
        $out .= $i === $n - 1
            ? '<li aria-current="page">' . e(plano($nombre)) . '</li>'
            : '<li><a href="' . e($ruta) . '">' . e(plano($nombre)) . '</a></li>';
    }
    return $out . '</ol></nav>';
}

/** Video de YouTube sin cookies, carga al hacer clic (rápido para SEO/Core Web Vitals). */
function video_youtube(?string $url, string $titulo): string
{
    $id = youtube_id($url);
    if (!$id) return '';
    return '<div class="video" data-yt="' . e($id) . '">'
        . '<img src="https://i.ytimg.com/vi/' . e($id) . '/hqdefault.jpg" alt="' . e($titulo) . '" loading="lazy" width="480" height="360">'
        . '<button type="button" class="play" aria-label="Reproducir video: ' . e($titulo) . '"></button></div>';
}

/* ---------- Galería / stickers ---------- */

/** Giro y retraso pseudoaleatorios pero estables por id (no cambian en cada carga: mejor para caché). */
function sticker_vars(int $id): string
{
    $rot = (($id * 37) % 15) - 7;          // -7° a 7°
    $del = (($id * 53) % 40) / 10;         // 0 a 3.9 s
    $dur = 5 + (($id * 29) % 30) / 10;     // 5 a 7.9 s
    return "--rot:{$rot}deg;--del:-{$del}s;--dur:{$dur}s";
}

/** Un sticker de la galería. $abrir = true lo vuelve botón que abre el visor. */
function sticker_galeria(array $g, bool $abrir = true): string
{
    $empresa = trim((string)$g['empresa']);
    $alt = trim($g['titulo'] . ($empresa ? ' · ' . $empresa : ''));
    $clase = 'stk' . (!empty($g['sticker']) ? ' stk--anim' : '');
    $img = img($g['imagen'], $alt, 'stk__img');
    $data = ' data-empresa="' . e(slugify($empresa)) . '"';
    if (!$abrir) return '<span class="' . $clase . '" style="' . sticker_vars((int)$g['id']) . '"' . $data . '>' . $img . '</span>';
    return '<figure class="' . $clase . '" style="' . sticker_vars((int)$g['id']) . '"' . $data . '>'
        . '<button type="button" class="stk__btn" data-visor data-src="' . e(media($g['imagen'])) . '" data-titulo="' . e($g['titulo']) . '" data-empresa-nombre="' . e($empresa) . '"'
        . (!empty($g['ficha']) ? ' data-ficha="' . e($g['ficha']) . '"' : '') . ' aria-label="Ampliar: ' . e($alt) . '">' . $img . '</button>'
        . ($empresa ? '<figcaption class="stk__pie">' . e($empresa) . '</figcaption>' : '')
        . '</figure>';
}

/** Tira de stickers en movimiento (Inicio). */
function tira_stickers(int $n = 14): string
{
    $items = filas('SELECT * FROM galeria WHERE publicado = 1 ORDER BY orden ASC, id ASC LIMIT ' . (int)$n);
    if (count($items) < 4) return '';
    $una = '';
    foreach ($items as $g) $una .= sticker_galeria($g, false);
    ob_start(); ?>
    <section class="tira" aria-labelledby="tira-titulo">
        <div class="contenedor tira__cab">
            <h2 class="titulo-md" id="tira-titulo"><?= ch('galeria', 'tira_titulo') ?></h2>
            <a class="enlace" href="/galeria"><?= ce('galeria', 'tira_cta') ?> →</a>
        </div>
        <div class="tira__pista" aria-hidden="true">
            <div class="tira__fila"><?= $una ?></div>
            <div class="tira__fila"><?= $una ?></div>
        </div>
    </section>
    <?php return ob_get_clean();
}
