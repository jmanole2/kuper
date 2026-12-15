<?php
// Import cost calculator. The internal values (freight, fees, duty) live in the admin panel and never reach the browser:
// the page sends the visitor's answers and gets back only the total, the VAT and the rest as one figure.
declare(strict_types=1);
require __DIR__ . '/../includes/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out(int $code, array $data): never { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function num(string $key): float { $v = str_replace(',', '.', c($key)); return is_numeric($v) ? max(0.0, (float)$v) : 0.0; }

const ORIGENES = ['mx' => 'México', 'us' => 'Estados Unidos', 'ca' => 'Canadá', 'eu' => 'Eurozona', 'cn' => 'China', 'otro' => 'Otro'];
const TERMINOS = ['FOB' => 'FOB', 'CIF' => 'CIF', 'CFR' => 'CFR', 'FAS' => 'FAS', 'NS' => 'No tengo esa información'];

/** "Texto | 21" lines from the panel → [[texto, 21.0], ...] */
function iva_opciones(): array
{
    $out = [];
    foreach (lines('calcp.iva_opciones') as $ln) {
        $parts = array_map('trim', explode('|', $ln, 2));
        $pct = isset($parts[1]) && is_numeric(str_replace(',', '.', $parts[1])) ? (float)str_replace(',', '.', $parts[1]) : 21.0;
        $out[] = [$parts[0], $pct];
    }
    return $out ?: [['General', 21.0]];
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['ok' => false, 'error' => 'Método no permitido.']);
if (!csrf_ok()) out(400, ['ok' => false, 'error' => 'La página caducó. Recárgala e inténtalo de nuevo.']);

// second step: the visitor leaves an e-mail to get the exact quote for the estimate they just made
if (($_POST['accion'] ?? '') === 'correo') {
    $id = (int)($_SESSION['calc_id'] ?? 0);
    if (!$id) out(400, ['ok' => false, 'error' => 'Haz primero el cálculo.']);
    $correo = clip((string)($_POST['correo'] ?? ''), 160);
    $nombre = clip((string)($_POST['nombre'] ?? ''), 120);
    $errors = [];
    if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) $errors[] = 'correo';
    if (($_POST['acepto'] ?? '') !== '1') $errors[] = 'acepto';
    if ($errors) out(422, ['ok' => false, 'error' => 'Revisa los campos marcados.', 'campos' => $errors]);
    db()->prepare("UPDATE registros SET correo = ?, nombre = ? WHERE id = ? AND tipo = 'calculadora'")->execute([$correo, $nombre, $id]);
    $to = c('site.correo_aviso');
    if ($to !== '' && filter_var($to, FILTER_VALIDATE_EMAIL) && function_exists('mail')) {
        $st = db()->prepare('SELECT producto, pais, mensaje FROM registros WHERE id = ?'); $st->execute([$id]); $r = $st->fetch() ?: [];
        $body = "Nombre: $nombre\nCorreo: $correo\nProducto: " . str_replace(["\r", "\n"], ' ', (string)($r['producto'] ?? '')) . "\nOrigen: " . ($r['pais'] ?? '') . "\n" . ($r['mensaje'] ?? '') . "\n";
        $host = preg_replace('/[^a-z0-9.\-]/i', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
        @mail($to, '=?UTF-8?B?' . base64_encode('Piden cotización exacta (calculadora) - ' . c('site.nombre')) . '?=', $body, "From: no-responder@$host\r\nContent-Type: text/plain; charset=UTF-8");
    }
    unset($_SESSION['calc_id']);
    out(200, ['ok' => true, 'mensaje' => c('calc.gracias')]);
}

// ---- answers ----
$valor = (float)str_replace(',', '.', (string)($_POST['valor'] ?? '0'));
$seguro = ($_POST['seguro'] ?? '') === 'si' ? 'si' : (($_POST['seguro'] ?? '') === 'no' ? 'no' : '');
$termino = (string)($_POST['termino'] ?? '');
$origen = (string)($_POST['origen'] ?? '');
$desc = clip((string)($_POST['descripcion'] ?? ''), 1000);
$ivas = iva_opciones();
$ivaIdx = (int)($_POST['iva'] ?? -1);

$errors = [];
if (!is_finite($valor) || $valor <= 0 || $valor > 1e9) $errors[] = 'valor';
if ($seguro === '') $errors[] = 'seguro';
if (!isset(TERMINOS[$termino])) $errors[] = 'termino';
if (!isset(ORIGENES[$origen])) $errors[] = 'origen';
$minChars = (int)num('calcp.min_desc'); $minWords = (int)num('calcp.min_palabras');
$words = preg_split('/\s+/u', $desc, -1, PREG_SPLIT_NO_EMPTY);
if (mb_strlen($desc) < $minChars || count($words) < $minWords) $errors[] = 'descripcion';
if (!isset($ivas[$ivaIdx])) $errors[] = 'iva';
if ($errors) {
    $msg = in_array('descripcion', $errors, true) && count($errors) === 1
        ? "Describe tu producto con más detalle (mínimo $minChars caracteres y $minWords palabras): qué es, material o composición y para qué se usa."
        : 'Revisa los campos marcados.';
    out(422, ['ok' => false, 'error' => $msg, 'campos' => $errors]);
}
if (!rate_ok('calc', 40, 3600)) out(429, ['ok' => false, 'error' => 'Demasiados cálculos seguidos. Inténtalo más tarde.']);

// ---- estimate (customs value → duty → import VAT on value + duty → fees) ----
$eu = $origen === 'eu';
$fletePct = num("calcp.flete_$origen") / 100;
$segPct = num($seguro === 'si' ? 'calcp.seguro_si' : 'calcp.seguro_no') / 100;
$carga = $flete = $seg = 0.0;
switch ($termino) {
    case 'CIF': break;                                   // the price already includes freight and insurance
    case 'CFR': $seg = $valor * $segPct; break;          // includes freight, not insurance
    case 'FAS': $carga = $valor * num('calcp.fas_extra') / 100; // + loading at origin, then like FOB
    default:    $flete = $valor * $fletePct; $seg = ($valor + $carga + $flete) * $segPct; // FOB / unknown
}
$aduana = $valor + $carga + $flete + $seg;
[$ivaTxt, $ivaPct] = $ivas[$ivaIdx];
if ($eu) {
    // inside the EU there is no customs: no duty and no import VAT (intra-community VAT is self-assessed)
    $arancel = 0.0; $iva = 0.0; $gastos = num('calcp.gastos_eu');
} else {
    $arancel = $aduana * num("calcp.arancel_$origen") / 100;
    $iva = ($aduana + $arancel) * $ivaPct / 100;
    $gastos = num('calcp.gastos');
}
$total = $aduana + $arancel + $iva + $gastos;
$otros = $total - $valor - $iva;

// keep the request: it tells the team what people want to import
$fmt = fn(float $n) => number_format($n, 0, ',', '.');
$resumen = 'Valor: ' . $fmt($valor) . ' € · Seguro por su cuenta: ' . ($seguro === 'si' ? 'Sí' : 'No') . ' · Término: ' . TERMINOS[$termino]
    . ' · IVA elegido: ' . $ivaTxt . " ($ivaPct %) · Estimación mostrada: " . $fmt($total) . ' €'
    . ' (flete ' . $fmt($flete) . ', seguro ' . $fmt($seg) . ', arancel ' . $fmt($arancel) . ', IVA ' . $fmt($iva) . ', gastos ' . $fmt($gastos) . ')';
db()->prepare("INSERT INTO registros (tipo, producto, pais, motivo, mensaje, extra, ip_hash) VALUES ('calculadora', ?, ?, ?, ?, ?, ?)")
    ->execute([$desc, ORIGENES[$origen], TERMINOS[$termino], $resumen, json_encode(['valor' => $valor, 'total' => round($total, 2)]), ip_hash()]);
$_SESSION['calc_id'] = (int)db()->lastInsertId();

out(200, [
    'ok' => true,
    'total' => round($total),
    'valor' => round($valor),
    'iva' => round($iva),
    'otros' => round($otros),
    'pct' => round(($total - $valor) / $valor * 100),
    'eu' => $eu,
]);
