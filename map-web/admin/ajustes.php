<?php
/**
 * Admin · ajustes generales, redes, correo y SEO técnico.
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_admin();

$grupos = [
    'General' => [
        'sitio_nombre' => ['Nombre del sitio', 'text'],
    ],
    'Correos' => [
        'email_notificaciones' => ['Correo que recibe los mensajes de contacto y alianzas', 'email', ['ayuda' => 'Usa un correo genérico del equipo, no uno personal.']],
        'email_remitente'      => ['Remitente de los avisos (del mismo dominio del sitio)', 'email', ['ayuda' => 'Ej. no-responder@aceleracionmap.com. En DreamHost crea el buzón para que no caiga en spam.']],
    ],
    'Redes sociales' => [
        'red_instagram' => ['Instagram', 'url'], 'red_linkedin' => ['LinkedIn', 'url'], 'red_facebook' => ['Facebook', 'url'],
        'red_youtube' => ['YouTube', 'url'], 'red_spotify' => ['Spotify (podcast)', 'url'],
    ],
    'SEO y medición' => [
        'ga4_id'           => ['ID de Google Analytics 4', 'text', ['ayuda' => 'Formato G-XXXXXXXXXX. Vacío = sin Analytics.']],
        'gsc_verificacion' => ['Verificación de Google Search Console (contenido de la meta etiqueta)', 'text'],
    ],
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();
    foreach ($grupos as $campos) {
        foreach ($campos as $k => $d) {
            $v = trim((string)($_POST[$k] ?? ''));
            if ($d[1] === 'url' && $v !== '' && !preg_match('#^https?://#i', $v)) $v = 'https://' . $v;
            if ($k === 'ga4_id' && $v !== '' && !preg_match('/^G-[A-Z0-9]+$/i', $v)) { flash('error', 'El ID de GA4 debe tener el formato G-XXXXXXXXXX.'); redirigir('/admin/ajustes.php'); }
            guardar_ajuste($k, $v);
        }
    }
    flash('ok', 'Ajustes guardados.');
    redirigir('/admin/ajustes.php');
}

admin_inicio('Ajustes y SEO', 'ajustes');
?>
<form method="post" class="adm-form" data-aviso-cambios>
    <?= csrf_campo() ?>
    <?php foreach ($grupos as $g => $campos): ?>
        <fieldset class="adm-seccion">
            <legend><?= e($g) ?></legend>
            <?php foreach ($campos as $k => $d): ?><?= campo_admin($k, ajuste($k), $d[0], $d[1], $d[2] ?? []) ?><?php endforeach; ?>
        </fieldset>
    <?php endforeach; ?>
    <fieldset class="adm-seccion">
        <legend>SEO automático</legend>
        <ul class="adm-lista">
            <li>Título, descripción e imagen para compartir de cada página: en <a href="/admin/paginas.php">Páginas</a>, sección SEO.</li>
            <li>Mapa del sitio: <a href="/sitemap.xml" target="_blank" rel="noopener">/sitemap.xml</a> (se actualiza solo). Envíalo en Search Console.</li>
            <li><a href="/robots.txt" target="_blank" rel="noopener">/robots.txt</a> bloquea /admin y, en entorno de desarrollo, todo el sitio.</li>
            <li>Datos estructurados: Organización, migas, FAQ (convocatoria), fichas de empresa y artículos/videos.</li>
        </ul>
    </fieldset>
    <div class="adm-barra-guardar"><button class="adm-btn" type="submit">Guardar</button></div>
</form>
<?php admin_fin();
