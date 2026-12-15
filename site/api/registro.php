<?php
// Receives the promotion sign-up, the contact form and the newsletter sign-up. Answers JSON.
declare(strict_types=1);
require __DIR__ . '/../includes/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out(int $code, array $data): never { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['ok' => false, 'error' => 'Método no permitido.']);
if (!csrf_ok()) out(400, ['ok' => false, 'error' => 'La página caducó. Recárgala e inténtalo de nuevo.']);
if (trim((string)($_POST['sitio_web'] ?? '')) !== '') out(200, ['ok' => true, 'mensaje' => 'Gracias.']); // honeypot: bots fill it

$tipo = in_array($_POST['tipo'] ?? '', ['promo', 'boletin'], true) ? $_POST['tipo'] : 'contacto';
if ($tipo === 'promo' && !promo_active()) out(400, ['ok' => false, 'error' => 'Esta promoción ya no está disponible.']);
if ($tipo === 'boletin' && c('boletin.activo') !== '1') out(400, ['ok' => false, 'error' => 'La suscripción no está disponible.']);
if (!rate_ok('form', 8, 3600)) out(429, ['ok' => false, 'error' => 'Demasiados envíos. Inténtalo más tarde.']);

$f = [];
foreach (['nombre' => 120, 'empresa' => 160, 'puesto' => 120, 'correo' => 160, 'telefono' => 40, 'pais' => 120, 'producto' => 200, 'motivo' => 200, 'mensaje' => 2000, 'web' => 200] as $k => $max) {
    $f[$k] = clip((string)($_POST[$k] ?? ''), $max);
}
// promotion only: optional website, brand owner yes/no, one optional product photo
$f['propietario'] = $tipo === 'promo' && in_array($_POST['propietario'] ?? '', ['si', 'no'], true) ? ($_POST['propietario'] === 'si' ? 'Sí' : 'No') : '';
if ($tipo !== 'promo') $f['web'] = '';
if ($f['web'] !== '' && !preg_match('~^https?://~i', $f['web'])) $f['web'] = 'https://' . $f['web'];
if ($f['web'] !== '' && !filter_var($f['web'], FILTER_VALIDATE_URL)) $f['web'] = '';

$errors = [];
if ($tipo !== 'boletin' && $f['nombre'] === '') $errors[] = 'nombre';
if (!filter_var($f['correo'], FILTER_VALIDATE_EMAIL)) $errors[] = 'correo';
if ($tipo === 'boletin') {
    if (($_POST['acepto'] ?? '') !== '1') $errors[] = 'acepto';
} elseif ($tipo === 'promo') {
    if ($f['empresa'] === '') $errors[] = 'empresa';
    if ($f['producto'] === '') $errors[] = 'producto';
    if (($_POST['acepto'] ?? '') !== '1') $errors[] = 'acepto';
} else {
    foreach (['puesto', 'empresa', 'motivo'] as $k) if ($f[$k] === '') $errors[] = $k;
    if (($_POST['acepto'] ?? '') !== '1') $errors[] = 'acepto';
}
if ($errors) out(422, ['ok' => false, 'error' => 'Revisa los campos marcados.', 'campos' => $errors]);

$adjunto = '';
if ($tipo === 'promo' && isset($_FILES['imagen']) && is_array($_FILES['imagen']) && ($_FILES['imagen']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
    if (in_array($_FILES['imagen']['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) out(422, ['ok' => false, 'error' => 'La imagen pesa más de 4 MB.', 'campos' => ['imagen']]);
    try { $adjunto = save_upload($_FILES['imagen'], ATTACH_DIR); }
    catch (RuntimeException $ex) { out(422, ['ok' => false, 'error' => $ex->getMessage(), 'campos' => ['imagen']]); }
}

if ($tipo === 'boletin') {
    // subscribing twice is not an error, it just doesn't duplicate the row
    $st = db()->prepare("SELECT 1 FROM registros WHERE tipo = 'boletin' AND lower(correo) = lower(?)");
    $st->execute([$f['correo']]);
    if ($st->fetchColumn()) out(200, ['ok' => true, 'mensaje' => c('boletin.gracias')]);
}

db()->prepare('INSERT INTO registros (tipo, nombre, empresa, puesto, correo, telefono, pais, producto, motivo, mensaje, web, propietario, adjunto, ip_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    ->execute([$tipo, $f['nombre'], $f['empresa'], $f['puesto'], $f['correo'], $f['telefono'], $f['pais'], $f['producto'], $f['motivo'], $f['mensaje'], $f['web'], $f['propietario'], $adjunto, ip_hash()]);
if ($adjunto !== '') $f['imagen'] = 'adjunta (ver en el panel)';

// optional e-mail notice (works where the hosting has mail() configured)
$to = c('site.correo_aviso');
if ($to !== '' && filter_var($to, FILTER_VALIDATE_EMAIL) && function_exists('mail')) {
    $subject = ['promo' => 'Nuevo registro a la promoción', 'boletin' => 'Nueva suscripción al boletín', 'contacto' => 'Nuevo mensaje de contacto'][$tipo] . ' - ' . c('site.nombre');
    $body = '';
    foreach ($f as $k => $v) if ($v !== '') $body .= ucfirst($k) . ': ' . str_replace(["\r", "\n"], ' ', $v) . "\n";
    $host = preg_replace('/[^a-z0-9.\-]/i', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
    @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, "From: no-responder@$host\r\nContent-Type: text/plain; charset=UTF-8");
}

out(200, ['ok' => true, 'mensaje' => c($tipo . '.gracias')]);
