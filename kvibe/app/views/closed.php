<?php
$soon = ($state ?? '') === 'soon';
$finalists = $soon ? [] : (array) cfg('finalists', []);
?>
<?php if ($finalists): ?>
<main class="landing results">
  <section class="hero" aria-labelledby="hero-title">
    <img class="deco d-gusano" src="<?= e(asset('assets/img/v3/deco-gusano.webp')) ?>" alt="" aria-hidden="true">
    <img class="deco d-estrellas" src="<?= e(asset('assets/img/v3/deco-estrellas.webp')) ?>" alt="" aria-hidden="true">
    <img class="deco d-nota" src="<?= e(asset('assets/img/v3/deco-nota.webp')) ?>" alt="" aria-hidden="true">
    <img class="deco d-espiral" src="<?= e(asset('assets/img/v3/deco-espiral.webp')) ?>" alt="" aria-hidden="true">

    <h1 id="hero-title" class="hero-head">
      <span class="over"><?= e(t('hero_over')) ?></span>
      <img class="hero-logo" src="<?= e(asset(cfg('assets.logo'))) ?>" alt="K-VIBE+" width="1000" height="460" fetchpriority="high">
      <span class="pill-hero"><span><?= e(t('hero_pill')) ?></span></span>
    </h1>

    <section class="finalists card" aria-labelledby="finalists-title">
      <p class="finalists-kicker"><?= e(t('finalists_kicker')) ?></p>
      <h2 id="finalists-title" class="section-title"><?= e(t('finalists_title')) ?></h2>
      <p class="finalists-text"><?= brand(t('finalists_text')) ?></p>
      <ul class="finalist-list">
        <?php foreach ($finalists as $i => $name): ?>
          <li class="finalist" style="--i:<?= (int) $i ?>">
            <span class="finalist-star" aria-hidden="true">✦</span>
            <span class="finalist-name"><?= e($name) ?></span>
          </li>
        <?php endforeach; ?>
      </ul>
      <p class="finalists-note"><?= brand(t('finalists_note')) ?></p>
    </section>

    <div class="claim">
      <p><span class="light">Sigue disfrutando</span><br><b><span class="nw">K-VIBE+</span> en el canal 564</b></p>
      <i class="claim-sep" aria-hidden="true"></i>
      <img class="claim-lg" src="<?= e(asset(cfg('assets.lg_logo'))) ?>" alt="LG Channels" width="520" height="92">
    </div>
  </section>
</main>
<?php else: ?>
<main class="narrow">
  <section class="card center">
    <div class="icon-badge" aria-hidden="true"><?= $soon ? '✦' : '★' ?></div>
    <h1 class="display sm"><?= e(t($soon ? 'soon_title' : 'closed_title')) ?></h1>
    <p><?= e(t($soon ? 'soon_text' : 'closed_text')) ?></p>
    <?php if (!$soon && cfg('winners_announce_date')): ?>
      <p class="announce">Los ganadores se anunciarán el <strong><?= e(cfg('winners_announce_date')) ?></strong>.</p>
    <?php endif; ?>
  </section>
</main>
<?php endif; ?>
