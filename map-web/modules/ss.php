<?php
/**
 * MAP · Styles & JS
 *   <?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/ss.php'; ?>
 * El ?v= usa la fecha de modificación del archivo: al subir un CSS/JS nuevo el navegador lo recarga solo.
 */
$v = fn(string $f) => '/' . $f . '?v=' . (@filemtime(ROOT . '/' . $f) ?: '1');
?>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Exo+2:ital,wght@0,400..900;1,700..900&family=Raleway:wght@400..800&display=swap">
    <link rel="stylesheet" href="<?= $v('assets/css/map.css') ?>">
    <script src="<?= $v('assets/js/map.js') ?>" defer></script>
<?php if ($ga = ajuste('ga4_id')): ?>
    <!-- Google Analytics 4 -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=<?= e($ga) ?>"></script>
    <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','<?= e($ga) ?>');</script>
<?php endif; ?>
