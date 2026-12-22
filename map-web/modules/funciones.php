<?php
/**
 * MAP · Funciones del sitio y del admin.
 */

/* ---------- Salida segura ---------- */

/** Escapa texto para HTML. */
function e($s): string
{
    return htmlspecialchars((string)($s ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Escapa y convierte [[texto]] en <span class="hl">texto</span> (palabra resaltada del diseño). */
function hl($s): string
{
    return preg_replace('/\[\[(.+?)\]\]/u', '<span class="hl">$1</span>', e($s));
}

/** Quita las marcas [[ ]] (para <title>, alt, meta). */
function plano($s): string
{
    return trim(preg_replace('/\[\[(.+?)\]\]/u', '$1', (string)$s));
}

/** Texto largo a párrafos <p>, respetando saltos de línea. */
function parrafos($s, string $clase = ''): string
{
    $s = trim((string)$s);
    if ($s === '') return '';
    $c = $clase ? ' class="' . e($clase) . '"' : '';
    $out = '';
    foreach (preg_split('/\R{2,}/u', $s) as $p) {
        $out .= '<p' . $c . '>' . nl2br(hl(trim($p)), false) . '</p>';
    }
    return $out;
}

/* ---------- URLs ---------- */

function url(string $ruta = '/'): string
{
    return rtrim(SITE_URL, '/') . '/' . ltrim($ruta, '/');
}

/** Ruta actual sin query string, normalizada. */
function ruta_actual(): string
{
    $p = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    return '/' . trim($p, '/');
}

/** Ruta pública de un archivo subido (o placeholder). */
function media(?string $archivo, string $placeholder = '/assets/img/placeholder.svg'): string
{
    if (!$archivo) return $placeholder;
    if (preg_match('#^https?://#', $archivo)) return $archivo;
    if (str_starts_with($archivo, '/assets/')) return $archivo;
    return '/uploads/' . ltrim($archivo, '/');
}

/** <img> con lazy-load, alt y dimensiones si se conocen. */
function img(?string $archivo, string $alt, string $clase = '', bool $lazy = true, string $sizes = ''): string
{
    $src = media($archivo);
    $dim = '';
    if ($archivo && !preg_match('#^https?://#', $archivo)) {
        $f = str_starts_with($archivo, '/assets/') ? ROOT . $archivo : ROOT . '/uploads/' . ltrim($archivo, '/');
        if (is_file($f) && ($i = @getimagesize($f))) $dim = ' width="' . $i[0] . '" height="' . $i[1] . '"';
    }
    return '<img src="' . e($src) . '" alt="' . e(plano($alt)) . '"' . $dim
        . ($clase ? ' class="' . e($clase) . '"' : '')
        . ($lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"')
        . ($sizes ? ' sizes="' . e($sizes) . '"' : '') . '>';
}

function slugify(string $s): string
{
    $s = mb_strtolower(trim($s));
    $s = strtr($s, ['á'=>'a','é'=>'e','í'=>'i','ó'=>'o','ú'=>'u','ü'=>'u','ñ'=>'n','à'=>'a','è'=>'e','ì'=>'i','ò'=>'o','ù'=>'u']);
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    return trim($s, '-') ?: 'item';
}

function youtube_id(?string $url): ?string
{
    if (!$url) return null;
    if (preg_match('~(?:youtu\.be/|youtube\.com/(?:watch\?v=|embed/|shorts/|live/))([A-Za-z0-9_-]{11})~', $url, $m)) return $m[1];
    return null;
}

function redirigir(string $ruta, int $codigo = 302): void
{
    header('Location: ' . $ruta, true, $codigo);
    exit;
}

function no_encontrado(): void
{
    http_response_code(404);
    require ROOT . '/404.php';
    exit;
}

/* ---------- Contenidos editables (config/contenidos.php + tabla contenidos) ---------- */

/** Todos los valores guardados de una página. */
function contenidos_de(string $pagina): array
{
    static $cache = [];
    if (!isset($cache[$pagina])) {
        $cache[$pagina] = [];
        foreach (filas('SELECT clave, valor FROM contenidos WHERE pagina = ?', [$pagina]) as $r) {
            $cache[$pagina][$r['clave']] = $r['valor'];
        }
    }
    return $cache[$pagina];
}

/** Definición de un campo en el registro de contenidos. */
function campo_def(string $pagina, string $clave): ?array
{
    global $CONTENIDOS;
    foreach ($CONTENIDOS[$pagina]['secciones'] ?? [] as $campos) {
        if (isset($campos[$clave])) return $campos[$clave];
    }
    return null;
}

/** Valor crudo de un contenido: lo guardado en el admin o el texto por defecto (V04). */
function c(string $pagina, string $clave)
{
    $guardado = contenidos_de($pagina);
    $def = campo_def($pagina, $clave);
    $tipo = $def[1] ?? 'text';
    if (array_key_exists($clave, $guardado)) {
        return $tipo === 'items' ? (json_decode($guardado[$clave], true) ?: []) : $guardado[$clave];
    }
    return $def[2] ?? ($tipo === 'items' ? [] : '');
}

/** Atajos de salida. */
function ce(string $p, string $k): string { return e(c($p, $k)); }   // escapado
function ch(string $p, string $k): string { return hl(c($p, $k)); }  // con [[resaltado]]
function cp(string $p, string $k, string $clase = ''): string { return parrafos(c($p, $k), $clase); }

/* ---------- Ajustes generales (tabla ajustes) ---------- */

function ajuste(string $clave, $defecto = '')
{
    static $a = null;
    if ($a === null) {
        $a = [];
        foreach (filas('SELECT clave, valor FROM ajustes') as $r) $a[$r['clave']] = $r['valor'];
    }
    return (isset($a[$clave]) && $a[$clave] !== '') ? $a[$clave] : $defecto;
}

function guardar_ajuste(string $clave, string $valor): void
{
    q('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)', [$clave, $valor]);
}

/* ---------- Convocatoria ---------- */

const ESTADOS_CONVOCATORIA = [
    'proxima' => 'Próxima convocatoria',
    'abierta' => 'Abierta',
    'ultimos' => 'Últimos días',
    'cerrada' => 'Cerrada / selección',
    'nueva'   => 'Nueva generación',
];

/** Estado vigente: manual desde el admin o automático por fechas. */
function estado_convocatoria(): string
{
    $modo = ajuste('conv_modo', 'manual');
    if ($modo === 'auto') {
        $hoy = date('Y-m-d');
        $abre = ajuste('conv_apertura');
        $cierra = ajuste('conv_cierre');
        $dias = (int)ajuste('conv_dias_ultimos', '7');
        if ($abre && $hoy < $abre) return 'proxima';
        if ($abre && $cierra && $hoy <= $cierra) {
            $limite = date('Y-m-d', strtotime($cierra . ' -' . $dias . ' days'));
            return $hoy > $limite ? 'ultimos' : 'abierta';
        }
        if ($cierra && $hoy > $cierra) return ajuste('conv_tras_cierre', 'cerrada');
    }
    $e = ajuste('conv_estado', 'proxima');
    return isset(ESTADOS_CONVOCATORIA[$e]) ? $e : 'proxima';
}

/** Textos y enlace del estado vigente (editables en Páginas > Convocatoria > Estados). */
function convocatoria(): array
{
    $e = estado_convocatoria();
    $postular = ajuste('conv_url_postulacion', '') ?: '/convocatoria#requisitos';
    $destinos = [
        'proxima' => '/convocatoria#interes',
        'abierta' => $postular,
        'ultimos' => $postular,
        'cerrada' => '/convocatoria#proceso',
        'nueva'   => '/empresas-sociales?generacion=' . urlencode(ajuste('conv_generacion_nueva', '7')),
    ];
    return [
        'estado'   => $e,
        'texto'    => c('convocatoria', "estado_{$e}_texto"),
        'cta'      => c('convocatoria', "estado_{$e}_cta"),
        'sticker'  => c('convocatoria', "estado_{$e}_sticker"),
        'url'      => $destinos[$e],
        'externo'  => in_array($e, ['abierta', 'ultimos'], true) && preg_match('#^https?://#', $postular),
        'fechas'   => ajuste('conv_fechas_texto', ''),
    ];
}

/** Atributos para enlaces externos medibles (UTM). */
function enlace_postulacion(string $url, string $origen): string
{
    if (!preg_match('#^https?://#', $url)) return $url;
    $sep = str_contains($url, '?') ? '&' : '?';
    return $url . $sep . 'utm_source=web_map&utm_medium=cta&utm_campaign=convocatoria&utm_content=' . rawurlencode($origen);
}

/* ---------- Seguridad ---------- */

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}

function csrf_campo(): string
{
    return '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">';
}

function csrf_ok(): bool
{
    return isset($_POST['csrf']) && hash_equals($_SESSION['csrf'] ?? '', (string)$_POST['csrf']);
}

/** Campos anti-spam para formularios públicos (honeypot + tiempo mínimo). */
function antispam_campos(): string
{
    return '<div class="hp" aria-hidden="true"><label>Deja vacío<input type="text" name="sitio_web" tabindex="-1" autocomplete="off"></label></div>'
        . '<input type="hidden" name="t" value="' . time() . '">';
}

/* ---------- Archivos subidos ---------- */

const MIME_PERMITIDOS = [
    'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp',
    'image/svg+xml' => 'svg', 'image/gif' => 'gif', 'application/pdf' => 'pdf',
];

/**
 * Guarda un archivo de $_FILES[$campo] en /uploads/AAAA/MM/ y devuelve la ruta relativa.
 * Devuelve null si no se subió nada. Lanza RuntimeException si el archivo no es válido.
 */
function subir_archivo(string $campo, array $permitidos = ['jpg', 'png', 'webp', 'svg', 'gif', 'pdf'], int $maxMB = 8): ?string
{
    return isset($_FILES[$campo]) ? guardar_subida($_FILES[$campo], $permitidos, $maxMB) : null;
}

/** Igual que subir_archivo, para inputs anidados: archivo_anidado('items', ['cifras', 3, 'logo']). */
function archivo_anidado(string $raiz, array $ruta): ?array
{
    if (empty($_FILES[$raiz])) return null;
    $f = [];
    foreach (['name', 'type', 'tmp_name', 'error', 'size'] as $k) {
        $v = $_FILES[$raiz][$k] ?? null;
        foreach ($ruta as $paso) $v = $v[$paso] ?? null;
        if ($v === null) return null;
        $f[$k] = $v;
    }
    return $f;
}

/** Valida y guarda un archivo con la forma de $_FILES['x']. */
function guardar_subida(?array $f, array $permitidos = ['jpg', 'png', 'webp', 'svg', 'gif', 'pdf'], int $maxMB = 8): ?string
{
    if (!$f || $f['error'] === UPLOAD_ERR_NO_FILE) return null;
    if ($f['error'] !== UPLOAD_ERR_OK) throw new RuntimeException('No se pudo subir el archivo (código ' . $f['error'] . ').');
    if ($f['size'] > $maxMB * 1024 * 1024) throw new RuntimeException("El archivo pesa más de {$maxMB} MB.");

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
    if ($mime === 'text/xml' || $mime === 'text/plain') {
        // Algunos servidores reportan SVG como XML/texto
        $head = file_get_contents($f['tmp_name'], false, null, 0, 1024);
        if (stripos($head, '<svg') !== false) $mime = 'image/svg+xml';
    }
    $ext = MIME_PERMITIDOS[$mime] ?? null;
    if (!$ext || !in_array($ext, $permitidos, true)) throw new RuntimeException('Tipo de archivo no permitido.');

    if ($ext === 'svg') {
        $svg = file_get_contents($f['tmp_name']);
        if (preg_match('/<script|on\w+\s*=|javascript:/i', $svg)) throw new RuntimeException('El SVG contiene código no permitido.');
    }

    $dir = date('Y/m');
    $abs = ROOT . '/uploads/' . $dir;
    if (!is_dir($abs) && !mkdir($abs, 0755, true)) throw new RuntimeException('No se pudo crear la carpeta de uploads.');

    $base = slugify(pathinfo($f['name'], PATHINFO_FILENAME));
    $nombre = substr($base, 0, 60) . '-' . bin2hex(random_bytes(3)) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], $abs . '/' . $nombre)) throw new RuntimeException('No se pudo guardar el archivo.');
    return $dir . '/' . $nombre;
}

/* ---------- Varios ---------- */

function fecha_corta(?string $f): string
{
    if (!$f) return '';
    $m = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    $t = strtotime($f);
    return $t ? date('j', $t) . ' ' . $m[(int)date('n', $t)] . ' ' . date('Y', $t) : '';
}

function recorta(string $s, int $n = 160): string
{
    $s = trim(preg_replace('/\s+/u', ' ', plano($s)));
    return mb_strlen($s) > $n ? rtrim(mb_substr($s, 0, $n - 1)) . '…' : $s;
}

/** Color de etiqueta por ámbito de impacto (paleta MAP). */
function color_ambito(string $ambito): string
{
    return match (true) {
        str_contains($ambito, 'Agricultura') => 'naranja',
        str_contains($ambito, 'circular')    => 'morado',
        default                              => 'lima',
    };
}
