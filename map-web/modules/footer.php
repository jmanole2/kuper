<?php
/**
 * MAP · Pie de página (cierra <main>).
 */
$redes = array_filter([
    'Instagram' => ajuste('red_instagram'),
    'LinkedIn'  => ajuste('red_linkedin'),
    'Facebook'  => ajuste('red_facebook'),
    'YouTube'   => ajuste('red_youtube'),
    'Spotify'   => ajuste('red_spotify'),
]);
$logo = c('global', 'logo_blanco') ?: c('global', 'logo');
?>
</main>
<footer class="pie">
    <div class="contenedor pie__in">
        <div class="pie__top">
            <div class="pie__marca">
                <a href="/" aria-label="MAP · Inicio">
                    <img src="<?= e($logo ? media($logo) : '/assets/img/logo-map.webp') ?>" alt="MAP · Mexico Accelerator Programme" width="360" height="205" loading="lazy">
                </a>
                <p class="pie__claim"><?= ce('global', 'claim') ?></p>
                <p class="pie__firma"><?= ce('global', 'firma') ?></p>
            </div>
            <nav class="pie__nav" aria-label="Pie de página">
                <a href="/contacto">Contacto</a>
                <a href="/galeria">Galería</a>
                <a href="/historias#prensa">Sala de prensa</a>
                <a href="#newsletter" data-ir-newsletter>Newsletter</a>
                <a href="/empresas-sociales">Directorio</a>
                <a href="/convocatoria">Convocatoria</a>
                <a href="/aviso-de-privacidad">Aviso de privacidad</a>
            </nav>
            <?php if ($redes): ?>
                <ul class="pie__redes" aria-label="Redes sociales">
                    <?php foreach ($redes as $red => $u): ?>
                        <li><a href="<?= e($u) ?>" target="_blank" rel="noopener"><?= $red ?></a></li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>
        </div>
        <div class="pie__logos">
            <?php foreach (c('global', 'logos_alianza') as $l): ?>
                <a href="<?= e($l['url'] ?: '#') ?>" target="_blank" rel="noopener" class="pie__logo">
                    <?php if (!empty($l['logo'])): ?>
                        <img src="<?= e(media($l['logo'])) ?>" alt="<?= e($l['nombre']) ?>" loading="lazy">
                    <?php else: ?>
                        <span><?= e($l['nombre']) ?></span>
                    <?php endif; ?>
                </a>
            <?php endforeach; ?>
        </div>
        <p class="pie__legal">© <?= date('Y') ?> Mexico Accelerator Programme · New Ventures</p>
    </div>
</footer>
<?php
// Barra fija de postulación en móvil mientras la convocatoria está abierta
$cv = convocatoria();
if (in_array($cv['estado'], ['abierta', 'ultimos'], true)): ?>
<div class="barra-postula" data-barra-postula>
    <span><?= e($cv['estado'] === 'ultimos' ? $cv['sticker'] : 'Convocatoria 2027') ?></span>
    <a class="btn btn--lima" href="<?= e(enlace_postulacion($cv['url'], 'barra_movil')) ?>"<?= $cv['externo'] ? ' target="_blank" rel="noopener"' : '' ?>>Postúlate →</a>
</div>
<?php endif; ?>
