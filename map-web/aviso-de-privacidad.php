<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'privacidad';
$seo = ['migas' => [['Inicio', '/'], ['Aviso de privacidad', '/aviso-de-privacidad']]];
?>
<!DOCTYPE html>
<html lang="es-MX">
<head>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/seo.php'; ?>
    <!-- Styles & JS -->
    <?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/ss.php'; ?>
</head>
<body>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/header.php'; ?>

<article class="contenedor contenedor--texto seccion articulo__cuerpo">
    <?= migas($seo['migas']) ?>
    <h1 class="titulo-lg"><?= ch('privacidad', 'h1') ?></h1>
    <?php if ($f = c('privacidad', 'fecha')): ?><p class="nota">Última actualización: <?= e($f) ?></p><?php endif; ?>
    <?= cp('privacidad', 'texto') ?>
</article>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
