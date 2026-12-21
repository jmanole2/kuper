<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';
http_response_code(404);

$pagina = 'inicio';
$seo = ['titulo' => 'Página no encontrada', 'descripcion' => 'La página que buscas no existe o cambió de dirección.', 'noindex' => true];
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

<section class="contenedor seccion error-404">
    <span class="sticker sticker--rosa sticker--xl" aria-hidden="true">404</span>
    <h1 class="titulo-xl">Esta página <span class="hl">no existe</span></h1>
    <p class="lead">Puede que haya cambiado de dirección. Prueba con alguna de estas secciones:</p>
    <div class="fila-botones">
        <a class="btn btn--lima" href="/">Inicio</a>
        <a class="btn btn--azul" href="/empresas-sociales">Empresas sociales</a>
        <a class="btn btn--carbon" href="/convocatoria">Convocatoria</a>
    </div>
</section>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/footer.php'; ?>
</body>
</html>
