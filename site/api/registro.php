<?php
// Receives the promotion sign-up and the contact form. Answers JSON.
declare(strict_types=1);
require __DIR__ . '/../includes/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out(int $code, array $data): never { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['ok' => false, 'error' => 'Método no permitido.']);
if (!csrf_ok()) out(400, ['ok' => false, 'error' => 'La página caducó. Recárgala e inténtalo de nuevo.']);
if (trim((string)($_POST['sitio_web'] ?? '')) !== '') out(200, ['ok' => true, 'mensaje' => 'Gracias.']); // honeypot: bots fill it

$tipo = ($_POST['tipo'] ?? '') === 'promo' ? 'promo' : 'contacto';
if ($tipo === 'promo' && !promo_active()) out(400, ['ok' => false, 'error' => 'Esta promoción ya no está disponible.']);
if (!rate_ok('form', 8, 3600)) out(429, ['ok' => false, 'error' => 'Demasiados envíos. Inténtalo más tarde.']);

$f = [];
foreach (['nombre' => 120, 'empresa' => 160, 'puesto' => 120, 'correo' => 160, 'telefono' => 40, 'pais' => 120, 'producto' => 200, 'motivo' => 200, 'mensaje' => 2000] as $k => $max) {
    $f[$k] = clip((string)($_POST[$k] ?? ''), $max);
}

$errors = [];
if ($f['nombre'] === '') $errors[] = 'nombre';
if (!filter_var($f['correo'], FILTER_VALIDATE_EMAIL)) $errors[] = 'correo';
if ($tipo === 'promo') {
    if ($f['empresa'] === '') $errors[] = 'empresa';
    if ($f['producto'] === '') $errors[] = 'producto';
    if (($_POST['acepto'] ?? '') !== '1') $errors[] = 'acepto';
} else {
    foreach (['puesto', 'empresa', 'motivo'] as $k) if ($f[$k] === '') $errors[] = $k;
}
if ($errors) out(422, ['ok' => false, 'error' => 'Revisa los campos marcados.', 'campos' => $errors]);

db()->prepare('INSERT INTO registros (tipo, nombre, empresa, puesto, correo, telefono, pais, producto, motivo, mensaje, ip_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    ->execute([$tipo, $f['nombre'], $f['empresa'], $f['puesto'], $f['correo'], $f['telefono'], $f['pais'], $f['producto'], $f['motivo'], $f['mensaje'], ip_hash()]);

// optional e-mail notice (works where the hosting has mail() configured)
$to = c('site.correo_aviso');
if ($to !== '' && filter_var($to, FILTER_VALIDATE_EMAIL) && function_exists('mail')) {
    $subject = ($tipo === 'promo' ? 'Nuevo registro a la promoción' : 'Nuevo mensaje de contacto') . ' - ' . c('site.nombre');
    $body = '';
    foreach ($f as $k => $v) if ($v !== '') $body .= ucfirst($k) . ': ' . str_replace(["\r", "\n"], ' ', $v) . "\n";
    $host = preg_replace('/[^a-z0-9.\-]/i', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
    @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, "From: no-responder@$host\r\nContent-Type: text/plain; charset=UTF-8");
}

out(200, ['ok' => true, 'mensaje' => $tipo === 'promo' ? c('promo.gracias') : c('contacto.gracias')]);
