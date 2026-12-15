<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';

$logo = c('site.logo') !== '' ? upload_src(c('site.logo')) : 'img/tradius-logo.png';
$name = c('site.nombre');
$promo = promo_active();
$today = date('Y-m-d');
$slides = items('soluciones');
// upcoming events by date; past or archived ones go grey below (unless set to hide once they pass)
$eventos = $pasados = [];
foreach (items('eventos') as $ev) {
    $gone = $ev['date'] !== '' && $ev['date'] < $today;
    if ($ev['status'] === 'archivado' || ($gone && $ev['status'] !== 'ocultar')) $pasados[] = $ev;
    elseif (!$gone) $eventos[] = $ev;
}
usort($eventos, fn($a, $b) => strcmp($a['date'], $b['date']));
usort($pasados, fn($a, $b) => strcmp($b['date'], $a['date']));
$pasados = array_slice($pasados, 0, max(0, (int)c('eventos.pasados_max')));
$slideIdx = [];
foreach ($slides as $i => $s) $slideIdx[mb_strtolower(trim($s['subtitle']))] = $i;
$ivaOps = [];
foreach (lines('calcp.iva_opciones') as $ln) $ivaOps[] = trim(explode('|', $ln, 2)[0]);
$langs = c('site.idiomas') === '1';
$socios = items('socios');
$faqs = items('faq');
$faqGroups = [];
foreach ($faqs as $q) $faqGroups[$q['subtitle']][] = $q;
$meses = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
$linkedin = c('site.linkedin');
$tel = c('contacto.telefono');
$telHref = 'tel:' . preg_replace('/[^0-9+]/', '', $tel);
$mail = c('contacto.correo');
// hero video: uploaded in the panel, else the one that ships with the site
$heroVideo = c('hero.video') !== '' ? upload_src(c('hero.video')) : (is_file(__DIR__ . '/video/hero.mp4') ? 'video/hero.mp4' : '');
$heroPoster = c('hero.poster') !== '' ? upload_src(c('hero.poster')) : (is_file(__DIR__ . '/video/hero.jpg') ? 'video/hero.jpg' : '');
$chev = '<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>';
?><!DOCTYPE html>
<html lang="es-ES">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e(c('site.titulo')) ?></title>
<meta name="description" content="<?= e(c('site.descripcion')) ?>">
<meta name="csrf" content="<?= e(csrf_token()) ?>">
<link rel="preload" href="fonts/inter-tight-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="img/favicon-32.png">
<link rel="apple-touch-icon" href="img/apple-touch-icon.png">
<meta name="theme-color" content="#16181b">
<link rel="stylesheet" href="<?= asset_url('styles.css') ?>">
</head>
<body<?= $promo ? ' class="has-promo"' : '' ?>>

<?php if ($promo): ?>
<button type="button" class="promo-strip" data-open-promo><span><?= e(c('promo.banner')) ?></span><b><?= e(c('promo.boton')) ?> →</b></button>
<?php endif; ?>

<header class="site-header" id="siteHeader">
  <div class="nav-bar">
    <a class="nav-logo" href="#top" aria-label="<?= e($name) ?>, inicio"><img src="<?= e($logo) ?>" alt=""><span><?= e($name) ?></span></a>
    <nav class="nav-links" aria-label="Principal">
      <div class="nav-item has-menu">
        <button type="button" aria-expanded="false">Servicios <?= $chev ?></button>
        <div class="nav-menu">
          <?php foreach ($slides as $i => $s): ?><a href="#plataforma" data-slide="<?= $i ?>"><?= e($s['title']) ?></a><?php endforeach; ?>
        </div>
      </div>
      <a class="nav-item nav-plain" href="#planes">Nosotros</a>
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
      <?php if ($langs): ?><div class="lang-switch notranslate" role="group" aria-label="Idioma" translate="no"><button type="button" data-lang="es">ES</button><button type="button" data-lang="en">EN</button><button type="button" data-lang="it">IT</button></div><?php endif; ?>
      <a class="btn btn-lime" href="#contacto"><?= e(c('nav.boton1')) ?></a>
      <?php if ($promo): ?><button type="button" class="btn btn-white" data-open-promo><?= e(c('nav.boton2')) ?></button><?php endif; ?>
      <a class="btn btn-grey" href="#eventos"><?= e(c('nav.boton3')) ?></a>
    </div>
    <button class="nav-burger" type="button" aria-label="Abrir menú" aria-expanded="false"><span></span><span></span></button>
  </div>
  <nav class="mobile-menu" aria-label="Menú móvil">
    <a href="#plataforma">Servicios</a>
    <a href="#planes">Nosotros</a>
    <a href="#porque">Proceso</a>
    <a href="#calculadora">Calculadora</a>
    <a href="#eventos">Eventos</a>
    <a href="#socios">Socios</a>
    <a href="#contacto">Contacto</a>
    <?php if ($langs): ?><div class="lang-switch notranslate" role="group" aria-label="Idioma" translate="no"><button type="button" data-lang="es">ES</button><button type="button" data-lang="en">EN</button><button type="button" data-lang="it">IT</button></div><?php endif; ?>
  </nav>
</header>

<main id="top">

<!-- HERO: full-screen video; headline 1 on arrival, the next ones as you scroll -->
<section class="hero" id="hero" aria-label="Presentación">
  <div class="hero-sticky">
    <?php if ($heroVideo !== ''): ?>
    <video class="hero-media" id="heroVideo" autoplay muted loop playsinline preload="auto"<?= $heroPoster !== '' ? ' poster="' . e($heroPoster) . '"' : '' ?> aria-hidden="true"><?php if ($heroVideo === 'video/hero.mp4' && is_file(__DIR__ . '/video/hero-movil.mp4')): ?><source src="video/hero-movil.mp4" type="video/mp4" media="(max-width: 800px)"><?php endif; ?><source src="<?= e($heroVideo) ?>" type="video/<?= str_ends_with($heroVideo, '.webm') ? 'webm' : 'mp4' ?>"></video>
    <?php elseif ($heroPoster !== ''): ?>
    <img class="hero-media" src="<?= e($heroPoster) ?>" alt="" aria-hidden="true">
    <?php endif; ?>
    <div class="hero-shade" aria-hidden="true"></div>
    <div class="hero-copy">
      <h1 class="hero-line reveal-chars"><?= e(c('hero.linea1')) ?></h1>
      <p class="hero-line reveal-chars"><?= e(c('hero.linea2')) ?></p>
      <p class="hero-line reveal-chars"><?= e(c('hero.linea3')) ?></p>
    </div>
    <div class="hero-scroll" aria-hidden="true"><span></span></div>
  </div>
</section>

<section class="product-grid" id="planes">
  <h2 class="h-display fade-up"><?= nl(c('planes.titulo')) ?></h2>
  <div class="cards-3">
    <?php
    $media = [
      // misión: ruta México → España sobre el océano
      '<svg viewBox="0 0 330 205"><rect class="m-bg" width="330" height="205"/><path class="m-line" d="M24 150c60-70 220-90 282-40"/><circle class="m-node" cx="40" cy="138" r="12"/><circle class="m-node on" cx="290" cy="104" r="16"/><text class="m-txt" x="24" y="178">MX</text><text class="m-txt" x="276" y="140">ES</text><rect class="m-card on" x="140" y="70" width="44" height="22" rx="3"/></svg>',
      // servicios: contenedores apilados
      '<svg viewBox="0 0 330 205"><rect class="m-bg" width="330" height="205"/><rect class="m-card" x="40" y="118" width="80" height="44" rx="3"/><rect class="m-card on" x="125" y="118" width="80" height="44" rx="3"/><rect class="m-card" x="210" y="118" width="80" height="44" rx="3"/><rect class="m-card" x="82" y="68" width="80" height="44" rx="3"/><rect class="m-card" x="167" y="68" width="80" height="44" rx="3"/><path class="m-line" d="M60 126v28M80 126v28M100 126v28M145 126v28M165 126v28M185 126v28M230 126v28M250 126v28M270 126v28M102 76v28M122 76v28M142 76v28M187 76v28M207 76v28M227 76v28"/><path class="m-line" d="M24 170h282"/></svg>',
      // por qué: red de socios en ambos continentes
      '<svg viewBox="0 0 330 205"><rect class="m-bg" width="330" height="205"/><path class="m-line" d="M165 102L70 50M165 102L260 50M165 102L70 156M165 102L260 156"/><circle class="m-node on" cx="165" cy="102" r="20"/><circle class="m-node" cx="70" cy="50" r="12"/><circle class="m-node" cx="260" cy="50" r="12"/><circle class="m-node" cx="70" cy="156" r="12"/><circle class="m-node" cx="260" cy="156" r="12"/></svg>',
    ];
    $links = ['#contacto', '#plataforma', '#contacto'];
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

<section class="calc" id="calculadora">
  <header class="sec-head fade-up">
    <p class="eyebrow"><?= e(c('calc.eyebrow')) ?></p>
    <h2 class="h-display"><?= e(c('calc.titulo')) ?></h2>
  </header>
  <div class="calc-body">
    <form class="calc-form" id="calcForm" novalidate>
      <p class="eyebrow left">Calculadora</p>
      <h3>Datos de tu envío:</h3>
      <div class="field-grid">
        <label class="field"><span>Valor estimado de la mercancía *</span><div class="money"><i>€</i><input type="number" name="valor" min="1" step="any" placeholder="20000" inputmode="decimal" required></div></label>
        <fieldset class="field choice"><legend>¿Contratarás el seguro por tu cuenta? *</legend>
          <div class="pills"><label><input type="radio" name="seguro" value="si" required><span>Sí</span></label><label><input type="radio" name="seguro" value="no"><span>No</span></label></div>
        </fieldset>
        <label class="field"><span>Elige tu término de venta *</span>
          <select name="termino" required><option value="">Elige una opción</option><option value="FOB">FOB</option><option value="CIF">CIF</option><option value="CFR">CFR</option><option value="FAS">FAS</option><option value="NS">No tengo esa información</option></select>
        </label>
        <label class="field"><span>Elige el país de origen / procedencia *</span>
          <select name="origen" required><option value="">Elige una opción</option><option value="mx">México</option><option value="us">Estados Unidos</option><option value="ca">Canadá</option><option value="eu">Eurozona</option><option value="cn">China</option><option value="otro">Otro</option></select>
        </label>
        <label class="field wide"><span>Descripción detallada de tu producto *</span><textarea name="descripcion" rows="3" maxlength="1000" required data-min="<?= (int)c('calcp.min_desc') ?>" data-words="<?= (int)c('calcp.min_palabras') ?>" placeholder="Ej.: café verde de especialidad en grano, arábica lavado, en sacos de yute de 60 kg, para tostar y vender en cafeterías"></textarea><small class="desc-count" aria-live="polite"></small></label>
        <label class="field wide"><span>Elige el IVA de importación *</span>
          <select name="iva" required><option value="">Elige una opción</option><?php foreach ($ivaOps as $i => $t): ?><option value="<?= $i ?>"><?= e($t) ?></option><?php endforeach; ?></select>
        </label>
      </div>
      <button class="btn-wide lime calc-go" type="submit">Calcular</button>
      <p class="form-msg" role="status" aria-live="polite"></p>
    </form>
    <div class="calc-result" id="calcResult">
      <p class="res-lead">Importar tu mercancía a España <em>cuesta aprox.</em></p>
      <p class="res-big"><b id="rTotal">—</b> <span>€</span></p>
      <p class="res-pct">Impuestos y gastos sobre el valor: <b><span id="rPct">—</span> %</b></p>
      <hr>
      <p class="res-sub">Desglose estimado:</p>
      <dl class="res-list">
        <div><dt>Valor de tu mercancía:</dt><dd><span id="rValor">—</span> €</dd></div>
        <div><dt>IVA de importación:</dt><dd><span id="rIva">—</span> €</dd></div>
        <div><dt>Transporte, seguro, aranceles y gestión:</dt><dd><span id="rOtros">—</span> €</dd></div>
      </dl>
      <p class="res-eu" id="rEu" hidden>Desde la Eurozona no hay aduana: no se paga arancel ni IVA de importación (el IVA se declara como compra intracomunitaria).</p>
      <p class="res-wait" id="rWait">Completa los datos y pulsa <b>Calcular</b>.</p>
      <form class="res-cta js-calc-mail" id="calcMail" hidden novalidate>
        <h4>¿Quieres la cotización exacta?</h4>
        <p>Déjanos tu correo: revisamos tu producto, su código arancelario y la mejor ruta logística.</p>
        <div class="mail-row">
          <label class="field"><span>Nombre</span><input name="nombre" maxlength="120" autocomplete="name"></label>
          <label class="field"><span>Correo *</span><input name="correo" type="email" required maxlength="160" autocomplete="email"></label>
        </div>
        <label class="check"><input type="checkbox" name="acepto" value="1" required> <span>Acepto la <a href="aviso.php" target="_blank" rel="noopener">política de privacidad</a> *</span></label>
        <button class="btn-wide dark" type="submit">Quiero la cotización exacta</button>
        <p class="form-msg" role="status" aria-live="polite"></p>
      </form>
    </div>
  </div>
  <aside class="calc-note fade-up" role="note"><b>Importante</b><p><?= nl(c('calc.nota')) ?></p></aside>
</section>

<section class="ops" id="porque">
  <header class="sec-head fade-up">
    <p class="eyebrow"><?= e(c('porque.eyebrow')) ?></p>
    <h2 class="h-display"><?= nl(c('porque.titulo')) ?></h2>
    <p class="sec-lead"><?= nl(c('porque.intro')) ?></p>
  </header>
  <div class="ops-body">
    <ol class="ops-list">
      <?php for ($i = 1; $i <= 4; $i++): ?>
      <li class="ops-step<?= $i === 1 ? ' is-on' : '' ?>">
        <span class="ops-num">0<?= $i ?></span>
        <h3><?= e(c("porque.p{$i}_titulo")) ?></h3>
        <p class="scrub"><?= e(c("porque.p{$i}_texto")) ?></p>
      </li>
      <?php endfor; ?>
    </ol>
    <div class="ops-media" aria-hidden="true">
      <div class="ops-frame">
        <?php for ($i = 1; $i <= 4; $i++): $clip = is_file(__DIR__ . "/video/paso$i.mp4") ? "video/paso$i.mp4" : ($heroVideo !== '' ? $heroVideo : ''); $still = is_file(__DIR__ . "/video/paso$i.jpg") ? "video/paso$i.jpg" : $heroPoster; ?>
        <?php if ($clip !== ''): ?><video class="ops-video<?= $i === 1 ? ' is-on' : '' ?>" data-step="<?= $i - 1 ?>" muted loop playsinline preload="<?= $i === 1 ? 'auto' : 'metadata' ?>"<?= $still !== '' ? ' poster="' . e($still) . '"' : '' ?> src="<?= e($clip) ?>"></video><?php endif; ?>
        <?php endfor; ?>
        <span class="ops-tag" id="opsTag">Paso 01</span>
      </div>
    </div>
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
      <?php if ($ev['subtitle'] !== ''): ?>
      <div class="event-date as-text"><b><?= e($ev['subtitle']) ?></b><?php if (!str_contains($ev['subtitle'], (string)$y)): ?><span><?= $y ?></span><?php endif; ?></div>
      <?php else: ?>
      <div class="event-date"><b><?= sprintf('%02d', $d) ?></b><span><?= e($meses[$m] ?? '') ?> <?= $y ?></span></div>
      <?php endif; ?>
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
  <?php if ($pasados): ?>
  <h3 class="events-past-title fade-up"><?= e(c('eventos.pasados_titulo')) ?></h3>
  <div class="event-list past">
    <?php foreach ($pasados as $ev): [$y, $m, $d] = array_map('intval', explode('-', $ev['date']) + [0, 0, 0]); ?>
    <article class="event is-past fade-up">
      <?php if ($ev['subtitle'] !== ''): ?>
      <div class="event-date as-text"><b><?= e($ev['subtitle']) ?></b><?php if (!str_contains($ev['subtitle'], (string)$y)): ?><span><?= $y ?></span><?php endif; ?></div>
      <?php else: ?>
      <div class="event-date"><b><?= sprintf('%02d', $d) ?></b><span><?= e($meses[$m] ?? '') ?> <?= $y ?></span></div>
      <?php endif; ?>
      <?php if ($ev['image'] !== ''): ?><img class="event-img" src="<?= e(upload_src($ev['image'])) ?>" alt="" loading="lazy"><?php endif; ?>
      <div class="event-info"><span class="event-done">Finalizado</span>
        <?php if ($ev['place'] !== ''): ?><p class="eyebrow-mono"><?= e($ev['place']) ?></p><?php endif; ?>
        <h3><?= e($ev['title']) ?></h3>
        <?php if ($ev['body'] !== ''): ?><p><?= nl($ev['body']) ?></p><?php endif; ?>
      </div>
      <?php if ($ev['url'] !== ''): ?><a class="btn-wide event-btn" href="<?= e($ev['url']) ?>" target="_blank" rel="noopener">Ver más</a><?php endif; ?>
    </article>
    <?php endforeach; ?>
  </div>
  <?php endif; ?>
</section>

<section class="statement" id="promesa">
  <header class="sec-head fade-up">
    <p class="eyebrow"><?= e(c('promesa.eyebrow')) ?></p>
    <h2 class="h-display"><?= nl(c('promesa.titulo')) ?></h2>
  </header>
  <?php if ($chips = lines('promesa.chips')): ?>
  <div class="grid-wall slim fade-up" style="--n:<?= min(5, count($chips)) ?>;--nm:<?= min(3, count($chips)) ?>">
    <?php foreach ($chips as $chip): [$txt, $to] = array_map('trim', explode('|', $chip, 2) + [1 => '']);
      $k = $slideIdx[mb_strtolower($to)] ?? null; $href = $k !== null ? '#plataforma' : (preg_match('~^(#[\w-]+|https?://\S+)$~', $to) ? $to : '#contacto'); ?>
    <a class="grid-cell chip-link" href="<?= e($href) ?>"<?= $k !== null ? ' data-slide="' . $k . '"' : '' ?>><span><?= e($txt) ?></span><i aria-hidden="true">→</i></a>
    <?php endforeach; ?>
  </div>
  <?php endif; ?>
  <div class="quote-band fade-up">
    <?php if (is_file(__DIR__ . '/video/barco.mp4')): ?><video class="band-video" id="bandVideo" muted loop playsinline preload="metadata" poster="video/barco.jpg" src="video/barco.mp4" aria-hidden="true"></video><?php endif; ?>
  <blockquote class="quote">
    <p><?= e(c('promesa.cita')) ?></p>
    <footer><b><?= e(c('promesa.autor')) ?></b><span><?= e(c('promesa.autor_sub')) ?></span></footer>
  </blockquote>
  </div>
</section>

<section class="contact" id="contacto">
  <h2 class="h-mid sweep center"><?= e(c('contacto.titulo')) ?></h2>
  <div class="contact-body">
    <div class="contact-info fade-up">
      <p><?= nl(c('contacto.intro')) ?></p>
      <ul class="lime-list"><?php foreach (lines('contacto.puntos') as $p): ?><li><?= e($p) ?></li><?php endforeach; ?></ul>
      <address class="contact-card">
        <b><?= e(c('contacto.empresa')) ?></b>
        <?php if (c('contacto.direccion') !== ''): ?><span><?= nl(c('contacto.direccion')) ?></span><?php endif; ?>
        <?php if ($mail !== ''): ?><a href="mailto:<?= e($mail) ?>"><?= e($mail) ?></a><?php endif; ?>
        <?php if ($tel !== ''): ?><a href="<?= e($telHref) ?>"><?= e($tel) ?></a><?php endif; ?>
        <?php if ($linkedin !== ''): ?><a href="<?= e($linkedin) ?>" target="_blank" rel="noopener">LinkedIn ↗</a><?php endif; ?>
      </address>
    </div>
    <form class="contact-form fade-up js-form" novalidate>
      <input type="hidden" name="tipo" value="contacto">
      <div class="hp" aria-hidden="true"><label>No llenar <input name="sitio_web" tabindex="-1" autocomplete="off"></label></div>
      <div class="field-grid">
        <label class="field"><span>Nombre completo *</span><input name="nombre" type="text" placeholder="Ana Pérez" required maxlength="120" autocomplete="name"></label>
        <label class="field"><span>Cargo *</span><input name="puesto" type="text" placeholder="Directora comercial" required maxlength="120" autocomplete="organization-title"></label>
        <label class="field"><span>Teléfono</span><input name="telefono" type="tel" placeholder="+34 600 000 000" maxlength="40" autocomplete="tel"></label>
        <label class="field"><span>Correo *</span><input name="correo" type="email" placeholder="nombre@correo.com" required maxlength="160" autocomplete="email"></label>
        <label class="field wide"><span>Empresa *</span><input name="empresa" type="text" placeholder="Mi empresa" required maxlength="160" autocomplete="organization"></label>
        <label class="field wide"><span>¿Cómo te ayudamos? *</span>
          <select name="motivo" required>
            <option value="">Elige una opción</option>
            <?php foreach (lines('contacto.opciones') as $o): ?><option><?= e($o) ?></option><?php endforeach; ?>
          </select>
        </label>
        <label class="field wide"><span>Cuéntanos tu proyecto (opcional)</span><textarea name="mensaje" rows="3" maxlength="2000" placeholder="Producto, país de origen y destino, volumen aproximado…"></textarea></label>
        <label class="check wide"><input type="checkbox" name="acepto" value="1" required> <span>Acepto la <a href="aviso.php" target="_blank" rel="noopener">política de privacidad</a> *</span></label>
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

<?php if ($socios): ?>
<section class="logo-wall" id="socios">
  <h2 class="h-display fade-up"><?= nl(c('socios.titulo')) ?></h2>
  <div class="grid-wall fade-up" style="--n:<?= min(6, count($socios)) ?>;--nm:<?= min(3, count($socios)) ?>">
    <?php foreach ($socios as $s): $tag = $s['url'] !== '' ? 'a' : 'div'; ?>
    <<?= $tag ?> class="grid-cell"<?= $s['url'] !== '' ? ' href="' . e($s['url']) . '" target="_blank" rel="noopener"' : '' ?>>
      <?php if ($s['image'] !== ''): ?><img src="<?= e(upload_src($s['image'])) ?>" alt="<?= e($s['title']) ?>" loading="lazy"><?php else: ?><span><?= e($s['title']) ?></span><?php endif; ?>
    </<?= $tag ?>>
    <?php endforeach; ?>
  </div>
</section>
<?php endif; ?>

</main>

<footer class="site-footer">
  <div class="foot-top">
    <div class="foot-brand">
      <a class="foot-logo" href="#top"><img src="<?= e($logo) ?>" alt=""><span><?= e($name) ?></span></a>
      <p><?= nl(c('site.pie')) ?></p>
      <p class="foot-contact">
        <?php if ($mail !== ''): ?><a href="mailto:<?= e($mail) ?>"><?= e($mail) ?></a><?php endif; ?>
        <?php if ($tel !== ''): ?><a href="<?= e($telHref) ?>"><?= e($tel) ?></a><?php endif; ?>
        <?php if (c('contacto.direccion') !== ''): ?><span><?= e(c('contacto.direccion')) ?></span><?php endif; ?>
      </p>
    </div>
    <nav class="foot-cols" aria-label="Pie de página">
      <div><h5>Servicios</h5><?php foreach ($slides as $k => $sl): ?><a href="#plataforma" data-slide="<?= $k ?>"><?= e($sl['title']) ?></a><?php endforeach; ?></div>
      <div><h5>Empresa</h5><a href="#planes">Nosotros</a><a href="#eventos">Eventos</a><a href="#socios">Socios</a><a href="#calculadora">Calculadora</a><a href="#faq">Preguntas</a><a href="#contacto">Contacto</a><?php if ($linkedin !== ''): ?><a href="<?= e($linkedin) ?>" target="_blank" rel="noopener">LinkedIn ↗</a><?php endif; ?></div>
      <div><h5>Legal</h5><a href="aviso.php">Política de privacidad</a></div>
    </nav>
    <?php if (c('boletin.activo') === '1'): ?>
    <form class="news-form js-form" novalidate>
      <input type="hidden" name="tipo" value="boletin">
      <div class="hp" aria-hidden="true"><label>No llenar <input name="sitio_web" tabindex="-1" autocomplete="off"></label></div>
      <h5><?= e(c('boletin.titulo')) ?></h5>
      <p><?= e(c('boletin.texto')) ?></p>
      <div class="news-row">
        <label class="sr-only" for="newsMail">Correo</label>
        <input id="newsMail" name="correo" type="email" required maxlength="160" placeholder="tu@correo.com" autocomplete="email">
        <button class="btn btn-lime" type="submit">Suscribirme</button>
      </div>
      <label class="check"><input type="checkbox" name="acepto" value="1" required> <span>Acepto la <a href="aviso.php" target="_blank" rel="noopener">política de privacidad</a></span></label>
      <p class="form-msg" role="status" aria-live="polite"></p>
    </form>
    <?php endif; ?>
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
      <?php if (c('promo.descuento') !== ''): ?><p class="promo-off"><?= e(c('promo.descuento')) ?></p><?php endif; ?>
      <h2 id="promoTitle"><?= e(c('promo.titulo')) ?></h2>
      <p><?= nl(c('promo.texto')) ?></p>
      <?php if (c('promo.fecha_limite') !== ''): [$py, $pm, $pd] = array_map('intval', explode('-', c('promo.fecha_limite'))); ?>
      <p class="promo-until">Válido hasta el <?= $pd ?> <?= e($meses[$pm] ?? '') ?> <?= $py ?></p>
      <?php endif; ?>
    </div>
    <form class="promo-form js-form" novalidate>
      <input type="hidden" name="tipo" value="promo">
      <div class="hp" aria-hidden="true"><label>No llenar <input name="sitio_web" tabindex="-1" autocomplete="off"></label></div>
      <label class="field half"><span>Nombre completo *</span><input name="nombre" required maxlength="120" autocomplete="name"></label>
      <label class="field half"><span>Empresa *</span><input name="empresa" required maxlength="160" autocomplete="organization"></label>
      <label class="field half"><span>Correo *</span><input name="correo" type="email" required maxlength="160" autocomplete="email"></label>
      <label class="field half"><span>Teléfono</span><input name="telefono" type="tel" maxlength="40" autocomplete="tel"></label>
      <label class="field half"><span>Producto a exportar *</span><input name="producto" required maxlength="200"></label>
      <label class="field half"><span>País de destino</span><input name="pais" maxlength="120" autocomplete="off"></label>
      <label class="field half"><span>Página web</span><input name="web" type="text" inputmode="url" maxlength="200" placeholder="www.tuempresa.com" autocomplete="url"></label>
      <fieldset class="field choice half"><legend>¿Eres el propietario de la marca?</legend>
        <div class="pills"><label><input type="radio" name="propietario" value="si"><span>Sí</span></label><label><input type="radio" name="propietario" value="no"><span>No</span></label></div>
      </fieldset>
      <label class="field file-field"><span>Imagen del producto (opcional)</span><input name="imagen" type="file" accept="image/jpeg,image/png,image/webp"><small>JPG, PNG o WEBP, máximo 4 MB.</small></label>
      <label class="check"><input type="checkbox" name="acepto" value="1" required> <span>Acepto la <a href="aviso.php" target="_blank" rel="noopener">política de privacidad</a> *</span></label>
      <button class="btn-wide lime" type="submit"><?= e(c('promo.boton')) ?></button>
      <p class="form-msg" role="status" aria-live="polite"></p>
      <p class="promo-fine"><?= nl(c('promo.condiciones')) ?></p>
    </form>
  </div>
</div>
<?php endif; ?>

<?php if ($langs): ?><div id="google_translate_element" hidden></div><?php endif; ?>
<script src="<?= asset_url('main.js') ?>" defer></script>
</body>
</html>
