<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$pagina = 'contacto';
$seo = ['migas' => [['Inicio', '/'], ['Contacto', '/contacto']]];
$motivos = array_column(c('contacto', 'motivos'), 'texto');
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

<section class="contenedor seccion grid-2">
    <div class="pila">
        <?= migas($seo['migas']) ?>
        <h1 class="titulo-xl"><?= ch('contacto', 'h1') ?></h1>
        <?= cp('contacto', 'intro', 'lead') ?>
    </div>
    <div class="tarjeta">
        <?= form_contacto('contacto', c('contacto', 'cta'), $motivos) ?>
    </div>
</section>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
