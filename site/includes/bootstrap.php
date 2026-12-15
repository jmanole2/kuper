<?php
// Shared setup for the public site, the API and the admin panel.
declare(strict_types=1);

const APP_ROOT = __DIR__ . '/..';
// Put the data folder outside the public web root if the hosting allows it (env KUPER_DATA_DIR).
define('DATA_DIR', getenv('KUPER_DATA_DIR') ?: APP_ROOT . '/data');
const UPLOAD_DIR = APP_ROOT . '/uploads';
const UPLOAD_URL = 'uploads';
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
// product photos sent with the promotion form: kept inside data/, which the web server never serves
define('ATTACH_DIR', DATA_DIR . '/adjuntos');

require_once __DIR__ . '/schema.php';

if (session_status() === PHP_SESSION_NONE) {
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Lax']);
    session_name('sitio_sess');
    session_start();
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    if (!is_dir(DATA_DIR)) mkdir(DATA_DIR, 0775, true);
    // random file name: even on a server that ignores .htaccess (e.g. Nginx) nobody can guess its URL
    $file = glob(DATA_DIR . '/sitio-*.sqlite')[0] ?? DATA_DIR . '/sitio-' . bin2hex(random_bytes(12)) . '.sqlite';
    $pdo = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    migrate($pdo);
    return $pdo;
}

function migrate(PDO $pdo): void
{
    $pdo->exec("
      CREATE TABLE IF NOT EXISTS content (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS items (
        id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '', subtitle TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
        date TEXT NOT NULL DEFAULT '', place TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '',
        image TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE INDEX IF NOT EXISTS items_type ON items(type, sort);
      CREATE TABLE IF NOT EXISTS registros (
        id INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT NOT NULL,
        nombre TEXT NOT NULL DEFAULT '', empresa TEXT NOT NULL DEFAULT '', puesto TEXT NOT NULL DEFAULT '',
        correo TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL DEFAULT '', pais TEXT NOT NULL DEFAULT '',
        producto TEXT NOT NULL DEFAULT '', motivo TEXT NOT NULL DEFAULT '', mensaje TEXT NOT NULL DEFAULT '',
        ip_hash TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS attempts (ip_hash TEXT NOT NULL, kind TEXT NOT NULL, ts INTEGER NOT NULL);
    ");
    // seed the example list items once
    $seeded = $pdo->query("SELECT value FROM content WHERE key = '_seeded'")->fetchColumn();
    if (!$seeded) {
        $ins = $pdo->prepare('INSERT INTO items (type, title, subtitle, body, date, place, url, image, sort) VALUES (?,?,?,?,?,?,?,?,?)');
        foreach (seed_items() as $i => $it) {
            $ins->execute([$it['type'], $it['title'] ?? '', $it['subtitle'] ?? '', $it['body'] ?? '', $it['date'] ?? '', $it['place'] ?? '', $it['url'] ?? '', $it['image'] ?? '', $i]);
        }
        $pdo->prepare("INSERT OR REPLACE INTO content (key, value) VALUES ('_seeded', '1')")->execute();
        $pdo->prepare("INSERT OR REPLACE INTO content (key, value) VALUES ('_v2', '1')")->execute();
    }
    // columns added after the first version
    $cols = fn(string $t) => array_column($pdo->query("PRAGMA table_info($t)")->fetchAll(), 'name');
    $have = $cols('registros');
    foreach (['web', 'propietario', 'adjunto', 'extra'] as $col) if (!in_array($col, $have, true)) $pdo->exec("ALTER TABLE registros ADD COLUMN $col TEXT NOT NULL DEFAULT ''");
    if (!in_array('status', $cols('items'), true)) $pdo->exec("ALTER TABLE items ADD COLUMN status TEXT NOT NULL DEFAULT ''");
    if (!$pdo->query("SELECT value FROM content WHERE key = '_v2'")->fetchColumn()) upgrade_v2($pdo);
}

/** Dec 2026 changes for sites installed before them: new services, and new default texts where the old ones were never edited. */
function upgrade_v2(PDO $pdo): void
{
    $old = [
        'calc.titulo' => '¿Cuánto cuesta poner tu mercancía en España?',
        'calc.nota' => 'Estimación orientativa: el arancel y el IVA se calculan sobre el valor en aduana (mercancía + flete + seguro). No incluye impuestos especiales ni otros cargos. Consulta el arancel exacto de tu producto antes de decidir; nosotros te ayudamos a confirmarlo.',
        'promesa.titulo' => 'Presencia formal en México y España para llevar tu producto a Europa',
        'promesa.chips' => "México\nEspaña\nAduanas\nLogística\nEuropa",
        'promesa.cita' => '“Nos comprometemos a ofrecer un servicio excepcional y a construir relaciones sólidas y duraderas con cada uno de nuestros clientes.”',
        'planes.c2_texto' => 'Análisis de mercado, asesoría en regulación aduanera y estrategias de importación y exportación, con especial énfasis en el mercado español.',
        'contacto.puntos' => "Consultoría de importación y exportación\nAnálisis de mercados internacionales\nLogística y aduanas",
        'contacto.opciones' => "Quiero exportar a España / Europa\nQuiero importar desde México\nAnálisis de mercado\nTrámites aduaneros y logística\nOtra cosa",
        'contacto.intro' => 'Llena el formulario y te contactamos para conocer tu proyecto:',
        'contacto.titulo' => 'Comunícate con nosotros: tenemos la estrategia acorde a tus necesidades',
    ];
    $del = $pdo->prepare('DELETE FROM content WHERE key = ? AND replace(value, char(13), \'\') = ?');
    foreach ($old as $k => $v) $del->execute([$k, $v]);
    $sort = (int)$pdo->query("SELECT COALESCE(MAX(sort), -1) + 1 FROM items WHERE type = 'soluciones'")->fetchColumn();
    $has = $pdo->prepare("SELECT 1 FROM items WHERE type = 'soluciones' AND title = ?");
    $ins = $pdo->prepare("INSERT INTO items (type, title, subtitle, body, sort) VALUES ('soluciones', ?, ?, ?, ?)");
    foreach (seed_items() as $it) {
        if ($it['type'] !== 'soluciones' || !in_array($it['subtitle'], ['Revisión en origen', 'Pallet mixto'], true)) continue;
        $has->execute([$it['title']]);
        if (!$has->fetchColumn()) $ins->execute([$it['title'], $it['subtitle'], $it['body'], $sort++]);
    }
    foreach (seed_items() as $it) {
        if ($it['type'] === 'faq' && $it['title'] === '¿Qué hace Tradius Hispana?') {
            $pdo->prepare("UPDATE items SET body = ? WHERE type = 'faq' AND title = ? AND body LIKE '%estrategias de exportación.'")->execute([$it['body'], $it['title']]);
        }
    }
    $pdo->prepare("UPDATE content SET value = value || ? WHERE key = 'aviso.texto' AND value NOT LIKE '%Google Translate%'")->execute([' Si eliges ver el sitio en inglés o italiano, la traducción automática la hace Google Translate, que puede usar sus propias cookies.']);
    $pdo->exec("UPDATE items SET title = '¿La calculadora da el coste exacto?' WHERE type = 'faq' AND title = '¿La calculadora da el costo exacto?'");
    $pdo->prepare("INSERT OR REPLACE INTO content (key, value) VALUES ('_v2', '1')")->execute();
}

// ---- content -----------------------------------------------------------------
function content_all(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;
    $cache = [];
    foreach (CONTENT_SCHEMA as $sec => $def) foreach ($def['fields'] as $k => $f) $cache["$sec.$k"] = $f['default'] ?? '';
    foreach (db()->query('SELECT key, value FROM content') as $r) $cache[$r['key']] = $r['value'];
    return $cache;
}
function c(string $key): string { return (string)(content_all()[$key] ?? ''); }
function lines(string $key): array { return array_values(array_filter(array_map('trim', explode("\n", c($key))), 'strlen')); }

function items(string $type, bool $onlyVisible = true): array
{
    $sql = 'SELECT * FROM items WHERE type = ?' . ($onlyVisible ? ' AND visible = 1' : '') . ' ORDER BY sort, id';
    $st = db()->prepare($sql);
    $st->execute([$type]);
    return $st->fetchAll();
}

function promo_active(): bool
{
    if (c('promo.activo') !== '1') return false;
    $limit = c('promo.fecha_limite');
    return $limit === '' || $limit >= date('Y-m-d');
}

// ---- output + security helpers ------------------------------------------------
function e(?string $s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function nl(string $s): string { return nl2br(e($s), false); }
function asset_url(string $path): string { return e($path) . '?v=' . (is_file(APP_ROOT . '/' . $path) ? filemtime(APP_ROOT . '/' . $path) : 0); }
// images that ship with the site live under img/; the ones uploaded from the admin panel under uploads/
function is_bundled_image(string $file): bool { return (bool)preg_match('#^(img|video)/[a-z0-9/_.-]+\.(jpe?g|png|webp|gif|svg|mp4|webm)$#i', $file) && !str_contains($file, '..'); }
function upload_src(string $file): string
{
    if ($file === '') return '';
    return is_bundled_image($file) ? $file : UPLOAD_URL . '/' . rawurlencode(basename($file));
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}
function csrf_field(): string { return '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">'; }
function csrf_ok(): bool { return is_string($_POST['csrf'] ?? null) && hash_equals(csrf_token(), $_POST['csrf']); }

function ip_hash(): string { return hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . secret_salt()); }
function secret_salt(): string
{
    static $salt = null;
    if ($salt !== null) return $salt;
    $salt = (string)db()->query("SELECT value FROM content WHERE key = '_salt'")->fetchColumn();
    if ($salt === '') { $salt = bin2hex(random_bytes(32)); db()->prepare("INSERT OR REPLACE INTO content (key, value) VALUES ('_salt', ?)")->execute([$salt]); }
    return $salt;
}
/** true when this IP made fewer than $max attempts of $kind in the last $seconds (and records this one) */
function rate_ok(string $kind, int $max, int $seconds): bool
{
    $pdo = db(); $now = time();
    $pdo->prepare('DELETE FROM attempts WHERE ts < ?')->execute([$now - 86400]);
    $st = $pdo->prepare('SELECT COUNT(*) FROM attempts WHERE ip_hash = ? AND kind = ? AND ts > ?');
    $st->execute([ip_hash(), $kind, $now - $seconds]);
    if ((int)$st->fetchColumn() >= $max) return false;
    $pdo->prepare('INSERT INTO attempts (ip_hash, kind, ts) VALUES (?,?,?)')->execute([ip_hash(), $kind, $now]);
    return true;
}

function clip(string $s, int $max): string { return mb_substr(trim($s), 0, $max); }

/** Saves an uploaded image (jpg/png/webp/gif), downsized to 1600 px. Returns the stored file name. */
function save_upload(array $file, string $dir = UPLOAD_DIR): string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) return '';
    if ($file['error'] !== UPLOAD_ERR_OK) throw new RuntimeException('No se pudo subir la imagen.');
    if ($file['size'] > MAX_UPLOAD_BYTES) throw new RuntimeException('La imagen pesa más de 4 MB.');
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'][$mime] ?? null;
    if (!$ext) throw new RuntimeException('Formato no permitido. Usa JPG, PNG, WEBP o GIF.');
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    $name = date('Ymd') . '-' . bin2hex(random_bytes(8)) . '.' . $ext;
    $dest = $dir . '/' . $name;
    if (!resize_image($file['tmp_name'], $dest, $mime, 1600) && !move_uploaded_file($file['tmp_name'], $dest)) {
        throw new RuntimeException('No se pudo guardar la imagen.');
    }
    return $name;
}
/** Saves an uploaded MP4/WEBM video as is. Returns the stored file name. */
function save_video(array $file): string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) return '';
    if (in_array($file['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) throw new RuntimeException('El video pesa más de lo que permite el hosting. Súbelo por FTP como video/hero.mp4.');
    if ($file['error'] !== UPLOAD_ERR_OK) throw new RuntimeException('No se pudo subir el video.');
    if ($file['size'] > MAX_VIDEO_BYTES) throw new RuntimeException('El video pesa más de 40 MB. Comprímelo o súbelo por FTP como video/hero.mp4.');
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $ext = ['video/mp4' => 'mp4', 'video/webm' => 'webm'][$mime] ?? null;
    if (!$ext) throw new RuntimeException('Formato no permitido. Usa MP4 (H.264) o WEBM.');
    if (!is_dir(UPLOAD_DIR)) mkdir(UPLOAD_DIR, 0775, true);
    $name = date('Ymd') . '-' . bin2hex(random_bytes(8)) . '.' . $ext;
    if (!move_uploaded_file($file['tmp_name'], UPLOAD_DIR . '/' . $name)) throw new RuntimeException('No se pudo guardar el video.');
    return $name;
}
function resize_image(string $src, string $dest, string $mime, int $max): bool
{
    if (!function_exists('imagecreatetruecolor') || $mime === 'image/gif') return false;
    $img = match ($mime) { 'image/jpeg' => @imagecreatefromjpeg($src), 'image/png' => @imagecreatefrompng($src), 'image/webp' => @imagecreatefromwebp($src), default => false };
    if (!$img) return false;
    $w = imagesx($img); $h = imagesy($img); $k = min(1, $max / max($w, $h));
    $out = imagecreatetruecolor((int)round($w * $k), (int)round($h * $k));
    imagealphablending($out, false); imagesavealpha($out, true);
    imagecopyresampled($out, $img, 0, 0, 0, 0, imagesx($out), imagesy($out), $w, $h);
    $ok = match ($mime) { 'image/jpeg' => imagejpeg($out, $dest, 85), 'image/png' => imagepng($out, $dest, 7), 'image/webp' => imagewebp($out, $dest, 85) };
    return (bool)$ok;
}
function delete_upload(string $name): void
{
    if ($name === '' || is_bundled_image($name)) return;
    $f = UPLOAD_DIR . '/' . basename($name);
    if (is_file($f)) @unlink($f);
}

function is_admin(): bool { return !empty($_SESSION['uid']); }
