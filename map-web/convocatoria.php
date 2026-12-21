<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'convocatoria';
$cv = convocatoria();
$faqs = filas('SELECT * FROM faqs WHERE publicado = 1 ORDER BY grupo, orden, id');
$gruposFaq = [];
foreach ($faqs as $q) $gruposFaq[$q['grupo'] ?: 'Preguntas frecuentes'][] = $q;
$bases = c('convocatoria', 'bases_pdf');
$colores = ['lima', 'blanca', 'naranja', 'morado', 'azul'];

$seo = ['migas' => [['Inicio', '/'], ['Convocatoria', '/convocatoria']]];
if ($faqs) {
    $seo['schema'][] = ['@context' => 'https://schema.org', '@type' => 'FAQPage',
        'mainEntity' => array_map(fn($q) => ['@type' => 'Question', 'name' => $q['pregunta'],
            'acceptedAnswer' => ['@type' => 'Answer', 'text' => $q['respuesta']]], $faqs)];
}
?>
<!DOCTYPE html>
<html lang="es-MX">
<head>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/seo.php'; ?>
    <!-- Styles & JS -->
    <?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/ss.php'; ?>
</head>
<body class="estado-<?= e($cv['estado']) ?>">
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/header.php'; ?>

<!-- Hero -->
<section class="conv-hero">
    <div class="contenedor conv-hero__in">
        <?= migas($seo['migas']) ?>
        <span class="pill pill--blanca"><?= ce('convocatoria', 'etiqueta') ?></span>
        <h1 class="titulo-xxl"><?= ch('convocatoria', 'h1') ?></h1>
        <?= cp('convocatoria', 'intro', 'lead') ?>
        <div class="conv-hero__estado" id="postular">
            <strong><?= e($cv['texto']) ?><?= $cv['fechas'] && in_array($cv['estado'], ['abierta', 'ultimos'], true) ? ' ' . e($cv['fechas']) : '' ?></strong>
            <div class="fila-botones">
                <?= boton_convocatoria('hero') ?>
                <a class="btn btn--borde" href="#requisitos">Consulta requisitos</a>
            </div>
            <?php if ($cv['estado'] === 'proxima'): ?>
                <form class="form-interes" id="interes" method="post" action="/api/form.php" data-form>
                    <input type="hidden" name="tipo" value="interes">
                    <?= csrf_campo() . antispam_campos() ?>
                    <label for="int-email"><?= ce('convocatoria', 'interes_label') ?></label>
                    <div class="fila-input">
                        <input id="int-email" name="email" type="email" required autocomplete="email" placeholder="nombre@correo.com">
                        <button class="btn btn--carbon" type="submit"><?= ce('convocatoria', 'interes_cta') ?></button>
                    </div>
                    <label class="check"><input type="checkbox" name="acepto" value="1" required> Acepto el <a href="/aviso-de-privacidad">aviso de privacidad</a>.</label>
                    <p class="form-msg" role="status" aria-live="polite" data-ok="Listo. Te avisaremos cuando abra la convocatoria." data-error="<?= ce('global', 'form_error') ?>"></p>
                </form>
            <?php endif; ?>
        </div>
        <span class="sticker sticker--rosa sticker--xl" aria-hidden="true"><?= e($cv['sticker']) ?></span>
    </div>
</section>

<!-- Datos clave -->
<section class="contenedor">
    <dl class="datos-clave">
        <?php foreach (c('convocatoria', 'datos') as $d): ?>
            <div><dt><?= e($d['etiqueta']) ?></dt><dd><?= e($d['valor']) ?></dd></div>
        <?php endforeach; ?>
    </dl>
</section>

<!-- Repensar -->
<section class="contenedor seccion grid-2">
    <div class="pila">
        <h2 class="titulo-lg"><?= ch('convocatoria', 'rep_titulo') ?></h2>
        <?= cp('convocatoria', 'rep_texto', 'lead') ?>
    </div>
    <div class="tarjeta tarjeta--giro">
        <h3 class="titulo-sm"><?= ch('convocatoria', 'perfil_titulo') ?></h3>
        <?= cp('convocatoria', 'perfil_texto') ?>
    </div>
</section>

<!-- Ámbitos -->
<section class="contenedor seccion--sin-top">
    <h2 class="titulo-md"><?= ch('convocatoria', 'amb_titulo') ?></h2>
    <div class="grid-3">
        <?php foreach (c('convocatoria', 'ambitos') as $i => $a): ?>
            <div class="tarjeta-color tarjeta-color--<?= ['lima', 'naranja', 'blanca'][$i % 3] ?>">
                <strong><?= e($a['titulo']) ?></strong><span><?= e($a['texto']) ?></span>
            </div>
        <?php endforeach; ?>
    </div>
    <p class="nota nota--italica"><?= ce('convocatoria', 'amb_nota') ?></p>
</section>

<!-- Requisitos -->
<section class="fondo-blanco" id="requisitos">
    <div class="contenedor seccion grid-2">
        <div class="pila">
            <h2 class="titulo-lg"><?= ch('convocatoria', 'req_titulo') ?></h2>
            <div class="tarjeta tarjeta--oscura">
                <span class="etiqueta-mini etiqueta-mini--lima"><?= ce('convocatoria', 'req_ref_titulo') ?></span>
                <?= cp('convocatoria', 'req_ref_texto') ?>
            </div>
            <?php if ($bases): ?><a class="enlace" href="<?= e(media($bases)) ?>" target="_blank" rel="noopener"><?= ce('convocatoria', 'bases_cta') ?> →</a><?php endif; ?>
        </div>
        <ul class="checklist">
            <?php foreach (c('convocatoria', 'requisitos') as $r): ?>
                <li><span class="check-ico" aria-hidden="true"></span><?= e($r['texto']) ?></li>
            <?php endforeach; ?>
        </ul>
    </div>
</section>

<!-- Beneficios -->
<section class="fondo-carbon">
    <div class="contenedor seccion">
        <h2 class="titulo-lg"><?= ch('convocatoria', 'ben_titulo') ?></h2>
        <div class="grid-5">
            <?php foreach (c('convocatoria', 'beneficios') as $i => $b): ?>
                <div class="tarjeta-color tarjeta-color--<?= $colores[$i % 5] ?>" style="--giro: <?= [-2, 1.5, -1, 2, -1.5][$i % 5] ?>deg">
                    <strong><?= e($b['titulo']) ?></strong><span><?= e($b['texto']) ?></span>
                </div>
            <?php endforeach; ?>
        </div>
        <?= cp('convocatoria', 'ben_nota') ?>
    </div>
</section>

<!-- Recorrido -->
<section class="contenedor seccion">
    <div class="grid-2 grid-2--abajo">
        <h2 class="titulo-lg"><?= ch('convocatoria', 'rec_titulo') ?></h2>
        <?= cp('convocatoria', 'rec_texto') ?>
    </div>
    <ol class="fases">
        <?php foreach (c('convocatoria', 'fases') as $i => $fa): ?>
            <li class="tarjeta">
                <span class="num-grande">0<?= $i + 1 ?></span>
                <div><strong class="titulo-xs"><?= e($fa['titulo']) ?></strong><p><?= e($fa['texto']) ?></p></div>
            </li>
        <?php endforeach; ?>
    </ol>
</section>

<!-- Experimentación, comunidad, continuidad -->
<section class="contenedor seccion--sin-top grid-3">
    <?php foreach (c('convocatoria', 'extras') as $i => $x): ?>
        <div class="tarjeta<?= $i === 0 ? ' tarjeta--lima' : '' ?>">
            <h3 class="titulo-xs"><?= e($x['titulo']) ?></h3>
            <?= parrafos($x['texto']) ?>
        </div>
    <?php endforeach; ?>
</section>

<!-- Quinta generación -->
<section class="fondo-azul">
    <div class="contenedor seccion">
        <h2 class="titulo-lg"><?= ch('convocatoria', 'g5_titulo') ?></h2>
        <div class="cifras cifras--4 cifras--claras">
            <?php foreach (c('convocatoria', 'g5') as $d): ?>
                <div class="cifra"><span class="cifra__num"><?= e($d['numero']) ?></span><span><?= e($d['texto']) ?></span></div>
            <?php endforeach; ?>
        </div>
        <a class="enlace enlace--blanco" href="/empresas-sociales"><?= ce('convocatoria', 'g5_cta') ?> →</a>
    </div>
</section>

<!-- Proceso -->
<section class="contenedor seccion" id="proceso">
    <h2 class="titulo-lg"><?= ch('convocatoria', 'proc_titulo') ?></h2>
    <ol class="pasos">
        <?php foreach (c('convocatoria', 'pasos') as $i => $p): ?>
            <li><span class="num-grande">0<?= $i + 1 ?></span><strong><?= e($p['titulo']) ?></strong><span><?= e($p['texto']) ?></span></li>
        <?php endforeach; ?>
    </ol>
</section>

<!-- FAQ -->
<?php if ($faqs): ?>
<section class="fondo-blanco" id="faq">
    <div class="contenedor seccion grid-faq">
        <div class="pila">
            <h2 class="titulo-lg"><?= ch('convocatoria', 'faq_titulo') ?></h2>
            <p><?= ce('convocatoria', 'faq_texto') ?> ¿Otra duda? <a href="/contacto?motivo=convocatoria">Escríbenos</a>.</p>
        </div>
        <div class="faq">
            <?php foreach ($gruposFaq as $grupo => $preguntas): ?>
                <h3 class="faq__grupo"><?= e($grupo) ?></h3>
                <?php foreach ($preguntas as $q): ?>
                    <details>
                        <summary><?= e($q['pregunta']) ?></summary>
                        <?= parrafos($q['respuesta']) ?>
                    </details>
                <?php endforeach; ?>
            <?php endforeach; ?>
        </div>
    </div>
</section>
<?php endif; ?>

<!-- CTA final -->
<section class="fondo-lima">
    <div class="contenedor seccion cta-final">
        <h2 class="titulo-lg"><?= ch('convocatoria', 'final_titulo') ?></h2>
        <div class="pila">
            <?= boton_convocatoria('cta_final', 'btn btn--carbon btn--xl') ?>
            <span class="cta-final__links">
                <?php if ($bases): ?><a href="<?= e(media($bases)) ?>" target="_blank" rel="noopener">Consultar bases</a> · <?php endif; ?>
                <a href="#faq">Resolver dudas</a>
            </span>
        </div>
    </div>
</section>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
