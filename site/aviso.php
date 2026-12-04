<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
?><!DOCTYPE html>
<html lang="es-ES">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Política de privacidad | <?= e(c('site.nombre')) ?></title>
<link rel="stylesheet" href="<?= asset_url('styles.css') ?>">
</head>
<body class="legal-page">
<main class="legal">
  <a class="legal-back" href="./">← Volver al inicio</a>
  <h1 class="h-mid">Política de privacidad</h1>
  <div class="legal-text"><?= nl(c('aviso.texto')) ?></div>
</main>
</body>
</html>
