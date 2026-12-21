<?php
/**
 * MAP · Recibe los formularios públicos: contacto, alianza, newsletter, interés.
 * Responde JSON si la petición viene de fetch(); si no, regresa a la página con ?enviado=1 / ?error=1.
 */
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/init.php';

$ajax = ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'fetch';
$volver = parse_url($_SERVER['HTTP_REFERER'] ?? '/', PHP_URL_PATH) ?: '/';

function responder(bool $ok, string $msg = ''): void
{
    global $ajax, $volver;
    if ($ajax) {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code($ok ? 200 : 422);
        echo json_encode(['ok' => $ok, 'mensaje' => $msg], JSON_UNESCAPED_UNICODE);
    } else {
        redirigir($volver . ($ok ? '?enviado=1' : '?error=1') . '#contenido', 303);
    }
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') responder(false, 'Método no permitido.');
if (!csrf_ok()) responder(false, 'La sesión expiró. Recarga la página e intenta de nuevo.');

// Anti-spam: honeypot lleno o envío en menos de 3 segundos → se descarta en silencio
if (!empty($_POST['sitio_web']) || (time() - (int)($_POST['t'] ?? 0)) < 3) responder(true);

// Límite: 5 envíos por sesión cada 10 minutos
$_SESSION['envios'] = array_filter($_SESSION['envios'] ?? [], fn($t) => $t > time() - 600);
if (count($_SESSION['envios']) >= 5) responder(false, 'Has enviado varios mensajes seguidos. Intenta en unos minutos.');

$tipo = (string)($_POST['tipo'] ?? '');
if (!in_array($tipo, ['contacto', 'alianza', 'newsletter', 'interes'], true)) responder(false, 'Formulario no válido.');

$email = trim((string)($_POST['email'] ?? ''));
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) responder(false, 'Escribe un correo electrónico válido.');
if (empty($_POST['acepto'])) responder(false, 'Necesitas aceptar el aviso de privacidad.');

$campo = fn(string $k, int $max) => trim(mb_substr(strip_tags((string)($_POST[$k] ?? '')), 0, $max));
$datos = [
    'tipo' => $tipo,
    'nombre' => $campo('nombre', 150),
    'organizacion' => $campo('organizacion', 150),
    'email' => mb_strtolower($email),
    'motivo' => $campo('motivo', 120),
    'mensaje' => $campo('mensaje', 4000),
    'pagina' => mb_substr($volver, 0, 190),
    'ip' => $_SERVER['REMOTE_ADDR'] ?? '',
];

if (in_array($tipo, ['contacto', 'alianza'], true) && ($datos['nombre'] === '' || $datos['mensaje'] === '')) {
    responder(false, 'Completa tu nombre y tu mensaje.');
}

// Newsletter / interés: no duplicar el mismo correo
if (in_array($tipo, ['newsletter', 'interes'], true) && valor('SELECT id FROM mensajes WHERE tipo = ? AND email = ?', [$tipo, $datos['email']])) {
    responder(true);
}

q('INSERT INTO mensajes (tipo, nombre, organizacion, email, motivo, mensaje, pagina, ip) VALUES (?,?,?,?,?,?,?,?)', array_values($datos));
$_SESSION['envios'][] = time();

// Aviso por correo al equipo (si está configurado en Ajustes)
$para = ajuste('email_notificaciones');
if ($para && in_array($tipo, ['contacto', 'alianza'], true)) {
    $de = ajuste('email_remitente', 'no-responder@' . (parse_url(SITE_URL, PHP_URL_HOST) ?: 'localhost'));
    $asunto = '=?UTF-8?B?' . base64_encode('MAP web · ' . ($tipo === 'alianza' ? 'Alianza' : 'Contacto') . ': ' . ($datos['motivo'] ?: $datos['nombre'])) . '?=';
    $cuerpo = "Nombre: {$datos['nombre']}\nOrganización: {$datos['organizacion']}\nCorreo: {$datos['email']}\nMotivo: {$datos['motivo']}\nPágina: {$datos['pagina']}\n\n{$datos['mensaje']}\n\n— Ver todos en " . url('/admin/mensajes.php');
    $cab = "From: MAP web <{$de}>\r\nReply-To: {$datos['email']}\r\nContent-Type: text/plain; charset=UTF-8";
    @mail($para, $asunto, $cuerpo, $cab);
}

responder(true);
