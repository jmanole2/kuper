<?php
if (empty($data['enabled']) || empty($data['items'])) return;
?>
<section class="section recetario" aria-labelledby="recetario-title">
    <div class="container">
        <?php if (!empty($data['title'])): ?><h2 class="h2 recetario__title" id="recetario-title"><?= e($data['title']) ?></h2><?php endif; ?>
        <ul class="recetario__grid">
            <?php $s = doc('settings'); foreach ($data['items'] as $idx => $r):
                $file = media_get($r['file'] ?? null);
                $href = $file ? media_url($file) : trim((string) ($r['fileUrl'] ?? ''));
                $ils = ['il-concha.webp', 'il-pan-rosa.webp', 'il-corazones.webp', 'il-baguettes.webp']; ?>
                <li class="recetario__card">
                    <div class="recetario__image">
                        <?php if (!empty($r['image'])): ?>
                            <?= img_fill($r['image'], ['sizes' => '(max-width: 600px) 100vw, 484px', 'alt' => 'Portada ' . ($r['title'] ?? '')]) ?>
                        <?php else: $lg = media_get($s['logoLight'] ?? null); ?>
                            <div class="recetario__cover" aria-hidden="true">
                                <?php if ($lg): ?><img class="logo" src="<?= e(media_url($lg)) ?>" alt=""><?php endif; ?>
                                <div><span class="accent">Amasando Recuerdos</span><br><strong><?= e($r['title'] ?? '') ?></strong></div>
                                <img class="il" src="<?= e(url('/assets/brand/' . $ils[$idx % count($ils)])) ?>" alt="">
                            </div>
                        <?php endif; ?>
                    </div>
                    <div class="recetario__copy">
                        <h3 class="recetario__name"><?= e($r['title'] ?? '') ?></h3>
                        <?php if (!empty($r['subtitle'])): ?><p class="recetario__sub"><?= e($r['subtitle']) ?></p><?php endif; ?>
                        <?php if ($href): ?>
                            <a class="recetario__download" href="<?= e($href) ?>"<?= $file ? ' download' : ' target="_blank" rel="noopener noreferrer"' ?>><?= e(($r['downloadLabel'] ?? '') ?: 'Descargar') ?> ↓<span class="sr-only"> <?= e($r['title'] ?? '') ?></span></a>
                        <?php else: ?>
                            <p class="recetario__soon">Próximamente</p>
                        <?php endif; ?>
                    </div>
                </li>
            <?php endforeach; ?>
        </ul>
    </div>
</section>
