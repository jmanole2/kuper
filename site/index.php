<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';

$logo = c('site.logo') !== '' ? upload_src(c('site.logo')) : 'img/kuper-logo.png';
$name = c('site.nombre');
$promo = promo_active();
$today = date('Y-m-d');
$eventos = array_values(array_filter(items('eventos'), fn($ev) => $ev['date'] >= $today));
usort($eventos, fn($a, $b) => strcmp($a['date'], $b['date']));
$socios = items('socios');
$slides = items('soluciones');
$faqs = items('faq');
$faqGroups = [];
foreach ($faqs as $q) $faqGroups[$q['subtitle']][] = $q;
$meses = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
$chev = '<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>';
?><!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e(c('site.titulo')) ?></title>
<meta name="description" content="<?= e(c('site.descripcion')) ?>">
<meta name="csrf" content="<?= e(csrf_token()) ?>">
<link rel="preload" href="fonts/inter-tight-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="<?= asset_url('styles.css') ?>">
</head>
<body<?= $promo ? ' class="has-promo"' : '' ?>>

<?php if ($promo): ?>
<button type="button" class="promo-strip" data-open-promo><span><?= e(c('promo.banner')) ?></span><b><?= e(c('promo.boton')) ?> →</b></button>
<?php endif; ?>

<header class="site-header" id="siteHeader">
  <div class="nav-bar">
    <a class="nav-logo" href="#top" aria-label="<?= e($name) ?>, inicio"><img src="<?= e($logo) ?>" alt="<?= e($name) ?>"></a>
    <nav class="nav-links" aria-label="Principal">
      <div class="nav-item has-menu">
        <button type="button" aria-expanded="false">Servicios <?= $chev ?></button>
        <div class="nav-menu">
          <a href="#planes"><?= e(c('planes.c1_titulo')) ?></a>
          <a href="#planes"><?= e(c('planes.c2_titulo')) ?></a>
          <a href="#planes"><?= e(c('planes.c3_titulo')) ?></a>
        </div>
      </div>
      <div class="nav-item has-menu">
        <button type="button" aria-expanded="false">Soluciones <?= $chev ?></button>
        <div class="nav-menu">
          <?php foreach ($slides as $s): ?><a href="#plataforma"><?= e($s['subtitle']) ?></a><?php endforeach; ?>
        </div>
      </div>
      <div class="nav-item has-menu">
        <button type="button" aria-expanded="false">Proceso <?= $chev ?></button>
        <div class="nav-menu">
          <a href="#porque">Cómo trabajamos</a>
          <a href="#calculadora">Calculadora</a>
        </div>
      </div>
      <a class="nav-item nav-plain" href="#eventos">Eventos</a>
      <a class="nav-item nav-plain" href="#socios">Socios</a>
    </nav>
    <div class="nav-cta">
      <a class="btn btn-lime" href="#planes"><?= e(c('nav.boton1')) ?></a>
      <a class="btn btn-white" href="#contacto"><?= e(c('nav.boton2')) ?></a>
      <a class="btn btn-grey" href="#contacto"><?= e(c('nav.boton3')) ?></a>
    </div>
    <button class="nav-burger" type="button" aria-label="Abrir menú" aria-expanded="false"><span></span><span></span></button>
  </div>
  <nav class="mobile-menu" aria-label="Menú móvil">
    <a href="#planes">Servicios</a>
    <a href="#plataforma">Soluciones</a>
    <a href="#porque">Proceso</a>
    <a href="#eventos">Eventos</a>
    <a href="#socios">Socios</a>
    <a href="#contacto">Contacto</a>
  </nav>
</header>

<main id="top">

<!-- HERO: the 3D ship sails, turns and becomes a digital twin as you scroll -->
<section class="hero" id="hero" aria-label="Presentación">
  <div class="hero-sticky">
    <canvas id="heroSky" aria-hidden="true"></canvas>
    <canvas id="heroShip" aria-hidden="true"></canvas>
    <canvas id="heroFx" aria-hidden="true"></canvas>
    <div class="hero-copy">
      <h1 class="hero-line reveal-chars"><?= e(c('hero.linea1')) ?></h1>
      <p class="hero-line reveal-chars"><?= e(c('hero.linea2')) ?></p>
      <p class="hero-line reveal-chars"><?= e(c('hero.linea3')) ?></p>
    </div>
    <div class="hero-scroll" aria-hidden="true"><span></span></div>
  </div>
</section>

<?php if ($socios): ?>
<section class="logo-wall" id="socios">
  <h2 class="h-display fade-up"><?= nl(c('socios.titulo')) ?></h2>
  <div class="grid-wall fade-up">
    <?php foreach ($socios as $s): $tag = $s['url'] !== '' ? 'a' : 'div'; ?>
    <<?= $tag ?> class="grid-cell"<?= $s['url'] !== '' ? ' href="' . e($s['url']) . '" target="_blank" rel="noopener"' : '' ?>>
      <?php if ($s['image'] !== ''): ?><img src="<?= e(upload_src($s['image'])) ?>" alt="<?= e($s['title']) ?>" loading="lazy"><?php else: ?><span><?= e($s['title']) ?></span><?php endif; ?>
    </<?= $tag ?>>
    <?php endforeach; ?>
  </div>
</section>
<?php endif; ?>

<section class="product-grid" id="planes">
  <h2 class="h-display fade-up"><?= nl(c('planes.titulo')) ?></h2>
  <div class="cards-3">
    <?php
    $media = [
      '<svg viewBox="0 0 330 205"><rect class="m-bg" width="330" height="205"/><rect class="m-in" x="24" y="26" width="170" height="34" rx="10"/><rect class="m-out" x="150" y="72" width="156" height="34" rx="10"/><rect class="m-in" x="24" y="118" width="210" height="34" rx="10"/><circle class="m-dot" cx="40" cy="178" r="4"/><circle class="m-dot d2" cx="56" cy="178" r="4"/><circle class="m-dot d3" cx="72" cy="178" r="4"/></svg>',
      '<svg viewBox="0 0 330 205"><rect class="m-bg" width="330" height="205"/><rect class="m-card" x="24" y="28" width="86" height="150" rx="8"/><rect class="m-card" x="122" y="28" width="86" height="150" rx="8"/><rect class="m-card on" x="220" y="28" width="86" height="150" rx="8"/><path class="m-line" d="M38 52h58M38 68h40M136 52h58M136 68h40M234 52h58M234 68h40"/></svg>',
      '<svg viewBox="0 0 330 205"><rect class="m-bg" width="330" height="205"/><path class="m-line" d="M165 102L70 50M165 102L260 50M165 102L70 156M165 102L260 156"/><circle class="m-node on" cx="165" cy="102" r="20"/><circle class="m-node" cx="70" cy="50" r="12"/><circle class="m-node" cx="260" cy="50" r="12"/><circle class="m-node" cx="70" cy="156" r="12"/><circle class="m-node" cx="260" cy="156" r="12"/></svg>',
    ];
    $links = ['#contacto', '#porque', '#plataforma'];
    for ($i = 1; $i <= 3; $i++): ?>
    <article class="p-card fade-up">
      <p class="eyebrow-mono"><?= e(c("planes.c{$i}_etiqueta")) ?></p>
      <h3><?= e(c("planes.c{$i}_titulo")) ?></h3>
      <p class="p-card-text"><?= nl(c("planes.c{$i}_texto")) ?></p>
      <div class="p-card-media" aria-hidden="true"><?= $media[$i - 1] ?></div>
      <a class="btn-wide" href="<?= $links[$i - 1] ?>"><?= e(c("planes.c{$i}_boton")) ?></a>
    </article>
    <?php endfor; ?>
  </div>
</section>

<section class="calc" id="calculadora" data-monthly="<?= (float)c('calc.costo_mensual') ?>">
  <header class="sec-head fade-up">
    <p class="eyebrow"><?= e(c('calc.eyebrow')) ?></p>
    <h2 class="h-display"><?= e(c('calc.titulo')) ?></h2>
  </header>
  <div class="calc-body">
    <form class="calc-form" id="calcForm" onsubmit="return false">
      <p class="eyebrow left">Calculadora</p>
      <h3>Cuéntanos de tu negocio:</h3>
      <div class="field-grid">
        <label class="field"><span>Mensajes por día</span><input type="number" id="cMsgs" min="0" value="80" inputmode="numeric"></label>
        <label class="field"><span>Minutos por mensaje</span><input type="number" id="cMin" min="0" value="3" inputmode="numeric"></label>
        <label class="field"><span>Días de atención por semana</span><input type="number" id="cDays" min="1" max="7" value="6" inputmode="numeric"></label>
        <label class="field"><span>Personas que responden</span><input type="number" id="cPeople" min="1" value="2" inputmode="numeric"></label>
        <label class="field wide"><span>Sueldo mensual por persona</span><div class="money"><i>$</i><input type="number" id="cWage" min="0" value="9000" inputmode="numeric"></div></label>
      </div>
      <label class="range">
        <span>¿Qué parte de esos mensajes son preguntas que se repiten?</span>
        <input type="range" id="cShare" min="1" max="10" value="6" step="1">
        <div class="range-scale"><b>1 - Pocas</b><b>5 - La mitad</b><b>10 - Casi todas</b></div>
      </label>
    </form>
    <div class="calc-result">
      <p class="res-lead">Con <?= e($name) ?> <em>tu negocio recupera</em></p>
      <p class="res-big"><span>$</span> <b id="rTotal">0</b> <small>al año</small></p>
      <p class="res-pct">Tiempo liberado: <b><span id="rPct">0</span>%</b></p>
      <hr>
      <p class="res-sub">Estimación mensual por concepto:</p>
      <dl class="res-list">
        <div><dt>Horas respondiendo mensajes <i>(al mes)</i>:</dt><dd><span id="rHours">0</span> h</dd></div>
        <div><dt>Costo de esas horas <i>(al mes)</i>:</dt><dd>$ <span id="rCost">0</span></dd></div>
        <div><dt>Ahorro con tu agente <i>(ya con mantenimiento)</i>:</dt><dd>$ <span id="rSave">0</span></dd></div>
      </dl>
      <p class="res-note">Es una estimación con los datos que escribes: horas = mensajes × minutos; costo por hora = sueldo ÷ 173 h. Considera el mantenimiento de $<?= e(number_format((float)c('calc.costo_mensual'))) ?> al mes; la configuración inicial es de $<?= e(number_format((float)c('calc.costo_inicial'))) ?>.</p>
      <div class="res-cta">
        <h4>¿Quieres saber más?</h4>
        <p>Escríbenos y revisamos tus números con calma para armar un cálculo a la medida.</p>
        <a class="btn-wide dark" href="#contacto">Hablar con nosotros</a>
      </div>
    </div>
  </div>
</section>

<section class="why" id="porque">
  <header class="sec-head fade-up">
    <p class="eyebrow"><?= e(c('porque.eyebrow')) ?></p>
    <h2 class="h-display"><?= nl(c('porque.titulo')) ?></h2>
    <p class="sec-lead"><?= nl(c('porque.intro')) ?></p>
  </header>
  <div class="steps">
    <div class="steps-counter" aria-hidden="true">
      <div class="digit"><div class="digit-reel"><span>0</span></div></div>
      <div class="digit"><div class="digit-reel" id="reelB"><span>1</span><span>2</span><span>3</span><span>4</span></div></div>
    </div>
    <ol class="steps-list">
      <?php for ($i = 1; $i <= 4; $i++): ?>
      <li class="step"><h3 class="scrub"><?= e(c("porque.p{$i}_titulo")) ?></h3><p class="scrub"><?= e(c("porque.p{$i}_texto")) ?></p></li>
      <?php endfor; ?>
    </ol>
  </div>
</section>

<?php if ($slides): ?>
<section class="platform" id="plataforma">
  <header class="sec-head fade-up">
    <p class="eyebrow"><?= e(c('plataforma.eyebrow')) ?></p>
    <h2 class="h-mid sweep"><?= e(c('plataforma.titulo')) ?></h2>
    <p class="sec-lead"><?= nl(c('plataforma.intro')) ?></p>
  </header>
  <div class="tabs-row">
    <div class="tabs" role="tablist" id="platTabs">
      <?php foreach ($slides as $i => $s): ?><button role="tab" class="tab<?= $i === 0 ? ' is-on' : '' ?>"><?= e($s['subtitle']) ?></button><?php endforeach; ?>
    </div>
    <div class="arrows">
      <button type="button" id="platPrev" aria-label="Anterior"><svg viewBox="0 0 10 16"><path d="M8 1L2 8l6 7"/></svg></button>
      <button type="button" id="platNext" aria-label="Siguiente"><svg viewBox="0 0 10 16"><path d="M2 1l6 7-6 7"/></svg></button>
    </div>
  </div>
  <div class="track-wrap">
    <div class="track" id="platTrack">
      <?php foreach ($slides as $i => $s): ?>
      <article class="slide<?= $i === 0 ? ' is-on' : '' ?>">
        <p class="eyebrow-mono"><?= e($s['subtitle']) ?></p>
        <h3><?= e($s['title']) ?></h3>
        <p class="slide-text"><?= nl($s['body']) ?></p>
        <a class="btn-wide light" href="#contacto">Más</a>
      </article>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<section class="events" id="eventos">
  <header class="sec-head fade-up">
    <p class="eyebrow"><?= e(c('eventos.eyebrow')) ?></p>
    <h2 class="h-display"><?= e(c('eventos.titulo')) ?></h2>
    <p class="sec-lead"><?= nl(c('eventos.intro')) ?></p>
  </header>
  <?php if ($eventos): ?>
  <div class="event-list">
    <?php foreach ($eventos as $ev): [$y, $m, $d] = array_map('intval', explode('-', $ev['date']) + [0, 0, 0]); ?>
    <article class="event fade-up">
      <div class="event-date"><b><?= sprintf('%02d', $d) ?></b><span><?= e($meses[$m] ?? '') ?> <?= $y ?></span></div>
      <?php if ($ev['image'] !== ''): ?><img class="event-img" src="<?= e(upload_src($ev['image'])) ?>" alt="" loading="lazy"><?php endif; ?>
      <div class="event-info">
        <?php if ($ev['place'] !== ''): ?><p class="eyebrow-mono"><?= e($ev['place']) ?></p><?php endif; ?>
        <h3><?= e($ev['title']) ?></h3>
        <?php if ($ev['body'] !== ''): ?><p><?= nl($ev['body']) ?></p><?php endif; ?>
      </div>
      <?php if ($ev['url'] !== ''): ?><a class="btn-wide event-btn" href="<?= e($ev['url']) ?>" target="_blank" rel="noopener">Registrarme</a><?php endif; ?>
    </article>
    <?php endforeach; ?>
  </div>
  <?php else: ?>
  <p class="events-empty"><?= e(c('eventos.vacio')) ?></p>
  <?php endif; ?>
</section>

<section class="statement" id="promesa">
  <header class="sec-head fade-up">
    <p class="eyebrow"><?= e(c('promesa.eyebrow')) ?></p>
    <h2 class="h-display"><?= nl(c('promesa.titulo')) ?></h2>
  </header>
  <?php if ($chips = lines('promesa.chips')): ?>
  <div class="grid-wall slim fade-up">
    <?php foreach ($chips as $chip): ?><div class="grid-cell"><span><?= e($chip) ?></span></div><?php endforeach; ?>
  </div>
  <?php endif; ?>
  <blockquote class="quote fade-up">
    <p><?= e(c('promesa.cita')) ?></p>
    <footer><b><?= e(c('promesa.autor')) ?></b><span><?= e(c('promesa.autor_sub')) ?></span></footer>
  </blockquote>
</section>

<section class="contact" id="contacto">
  <h2 class="h-mid sweep center"><?= e(c('contacto.titulo')) ?></h2>
  <div class="contact-body">
    <div class="contact-info fade-up">
      <p><?= nl(c('contacto.intro')) ?></p>
      <ul class="lime-list"><?php foreach (lines('contacto.puntos') as $p): ?><li><?= e($p) ?></li><?php endforeach; ?></ul>
      <p class="muted"><?= e(c('contacto.cierre')) ?></p>
    </div>
    <form class="contact-form fade-up js-form" novalidate>
      <input type="hidden" name="tipo" value="contacto">
      <div class="hp" aria-hidden="true"><label>No llenar <input name="sitio_web" tabindex="-1" autocomplete="off"></label></div>
      <div class="field-grid">
        <label class="field"><span>Nombre completo *</span><input name="nombre" type="text" placeholder="Ana Pérez" required maxlength="120" autocomplete="name"></label>
        <label class="field"><span>Puesto *</span><input name="puesto" type="text" placeholder="Dueña del negocio" required maxlength="120" autocomplete="organization-title"></label>
        <label class="field"><span>Teléfono</span><input name="telefono" type="tel" placeholder="55 1234 5678" maxlength="40" autocomplete="tel"></label>
        <label class="field"><span>Correo *</span><input name="correo" type="email" placeholder="nombre@correo.com" required maxlength="160" autocomplete="email"></label>
        <label class="field wide"><span>Nombre de tu negocio *</span><input name="empresa" type="text" placeholder="Mi negocio" required maxlength="160" autocomplete="organization"></label>
        <label class="field wide"><span>¿Cómo te ayudamos? *</span>
          <select name="motivo" required>
            <option value="">Elige una opción</option>
            <?php foreach (lines('contacto.opciones') as $o): ?><option><?= e($o) ?></option><?php endforeach; ?>
          </select>
        </label>
      </div>
      <button class="btn-wide lime" type="submit">Enviar</button>
      <p class="form-msg" role="status" aria-live="polite"></p>
    </form>
  </div>
</section>

<?php if ($faqGroups): ?>
<section class="faq" id="faq">
  <header class="faq-head fade-up">
    <h2 class="h-mid"><?= e(c('faq.titulo')) ?></h2>
    <p><?= e(c('faq.intro')) ?></p>
    <div class="tabs vertical" role="tablist" id="faqTabs">
      <?php $g = 0; foreach (array_keys($faqGroups) as $cat): ?><button role="tab" class="tab<?= $g === 0 ? ' is-on' : '' ?>" data-g="<?= $g++ ?>"><?= e($cat) ?></button><?php endforeach; ?>
    </div>
  </header>
  <div class="faq-list">
    <?php $g = 0; foreach ($faqGroups as $qs): ?>
    <div class="faq-group<?= $g === 0 ? ' is-on' : '' ?>" data-g="<?= $g++ ?>">
      <?php foreach ($qs as $i => $q): ?><details<?= $i === 0 ? ' open' : '' ?>><summary><?= e($q['title']) ?></summary><p><?= nl($q['body']) ?></p></details><?php endforeach; ?>
    </div>
    <?php endforeach; ?>
  </div>
</section>
<?php endif; ?>

</main>

<footer class="site-footer">
  <div class="foot-top">
    <div class="foot-brand">
      <img src="<?= e($logo) ?>" alt="<?= e($name) ?>">
      <p><?= nl(c('site.pie')) ?></p>
    </div>
    <nav class="foot-cols" aria-label="Pie de página">
      <div><h5>Servicios</h5><a href="#planes"><?= e(c('planes.c1_titulo')) ?></a><a href="#planes"><?= e(c('planes.c2_titulo')) ?></a><a href="#planes"><?= e(c('planes.c3_titulo')) ?></a></div>
      <div><h5>Empresa</h5><a href="#eventos">Eventos</a><a href="#socios">Socios</a><a href="#faq">Preguntas</a><a href="#contacto">Contacto</a></div>
      <div><h5>Legal</h5><a href="aviso.php">Aviso de privacidad</a></div>
    </nav>
  </div>
  <div class="foot-bottom">
    <span>© <?= date('Y') ?> <?= e($name) ?></span>
    <span><?= e(c('site.pie_derecha')) ?></span>
  </div>
</footer>

<?php if ($promo): ?>
<div class="promo-modal" id="promoModal" role="dialog" aria-modal="true" aria-labelledby="promoTitle" hidden data-delay="<?= (int)c('promo.segundos') ?>">
  <div class="promo-backdrop" data-close-promo></div>
  <div class="promo-box">
    <button type="button" class="promo-close" aria-label="Cerrar" data-close-promo>×</button>
    <div class="promo-side">
      <p class="eyebrow-mono"><?= e(c('promo.etiqueta')) ?></p>
      <p class="promo-off"><?= e(c('promo.descuento')) ?></p>
      <h2 id="promoTitle"><?= e(c('promo.titulo')) ?></h2>
      <p><?= nl(c('promo.texto')) ?></p>
      <?php if (c('promo.fecha_limite') !== ''): [$py, $pm, $pd] = array_map('intval', explode('-', c('promo.fecha_limite'))); ?>
      <p class="promo-until">Válido hasta el <?= $pd ?> <?= e($meses[$pm] ?? '') ?> <?= $py ?></p>
      <?php endif; ?>
    </div>
    <form class="promo-form js-form" novalidate>
      <input type="hidden" name="tipo" value="promo">
      <div class="hp" aria-hidden="true"><label>No llenar <input name="sitio_web" tabindex="-1" autocomplete="off"></label></div>
      <label class="field"><span>Nombre completo *</span><input name="nombre" required maxlength="120" autocomplete="name"></label>
      <label class="field"><span>Empresa *</span><input name="empresa" required maxlength="160" autocomplete="organization"></label>
      <label class="field"><span>Correo *</span><input name="correo" type="email" required maxlength="160" autocomplete="email"></label>
      <label class="field"><span>Teléfono / WhatsApp</span><input name="telefono" type="tel" maxlength="40" autocomplete="tel"></label>
      <label class="field"><span>Producto a exportar *</span><input name="producto" required maxlength="200"></label>
      <label class="field"><span>País de destino</span><input name="pais" maxlength="120" autocomplete="off"></label>
      <label class="check"><input type="checkbox" name="acepto" value="1" required> <span>Acepto el <a href="aviso.php" target="_blank" rel="noopener">aviso de privacidad</a> *</span></label>
      <button class="btn-wide lime" type="submit"><?= e(c('promo.boton')) ?></button>
      <p class="form-msg" role="status" aria-live="polite"></p>
      <p class="promo-fine"><?= nl(c('promo.condiciones')) ?></p>
    </form>
  </div>
</div>
<?php endif; ?>

<script src="<?= asset_url('main.js') ?>" defer></script>
<script type="module" src="<?= asset_url('hero-ship.js') ?>"></script>
</body>
</html>
