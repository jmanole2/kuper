<?php
/**
 * Admin · estado de la convocatoria (los 5 estados del documento maestro).
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();

$campos = ['conv_modo', 'conv_estado', 'conv_apertura', 'conv_cierre', 'conv_dias_ultimos', 'conv_tras_cierre', 'conv_fechas_texto', 'conv_url_postulacion', 'conv_generacion_nueva'];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();
    foreach ($campos as $k) guardar_ajuste($k, trim((string)($_POST[$k] ?? '')));
    flash('ok', 'Convocatoria actualizada. El sitio ya muestra el estado nuevo.');
    redirigir('/admin/convocatoria.php');
}
$cv = convocatoria();

admin_inicio('Convocatoria', 'convocatoria');
?>
<div class="adm-grid adm-grid--2">
<form method="post" class="adm-form adm-tarjeta">
    <?= csrf_campo() ?>
    <h2>Estado</h2>
    <fieldset class="campo campo--radios">
        <legend>¿Cómo se decide el estado?</legend>
        <label><input type="radio" name="conv_modo" value="manual"<?= ajuste('conv_modo', 'manual') === 'manual' ? ' checked' : '' ?>> Lo elijo yo</label>
        <label><input type="radio" name="conv_modo" value="auto"<?= ajuste('conv_modo') === 'auto' ? ' checked' : '' ?>> Automático según las fechas</label>
    </fieldset>
    <fieldset class="campo campo--radios">
        <legend>Estado manual</legend>
        <?php foreach (ESTADOS_CONVOCATORIA as $k => $t): ?>
            <label><input type="radio" name="conv_estado" value="<?= $k ?>"<?= ajuste('conv_estado', 'proxima') === $k ? ' checked' : '' ?>> <?= e($t) ?></label>
        <?php endforeach; ?>
    </fieldset>

    <h2>Fechas (modo automático)</h2>
    <?= campo_admin('conv_apertura', ajuste('conv_apertura'), 'Apertura', 'date') ?>
    <?= campo_admin('conv_cierre', ajuste('conv_cierre'), 'Cierre', 'date') ?>
    <?= campo_admin('conv_dias_ultimos', ajuste('conv_dias_ultimos', '7'), 'Días antes del cierre para «Últimos días»', 'number', ['min' => 1, 'max' => 30]) ?>
    <?= campo_admin('conv_tras_cierre', ajuste('conv_tras_cierre', 'cerrada'), 'Después del cierre mostrar', 'select', ['opciones' => ['cerrada' => 'Cerrada / selección', 'nueva' => 'Nueva generación']]) ?>

    <h2>Textos y enlaces</h2>
    <?= campo_admin('conv_fechas_texto', ajuste('conv_fechas_texto'), 'Texto de fechas visible (vacío hasta ratificar)', 'text', ['ayuda' => 'Ej. «Postulaciones abiertas hasta el 19 de febrero de 2027». Se muestra solo con la convocatoria abierta.']) ?>
    <?= campo_admin('conv_url_postulacion', ajuste('conv_url_postulacion', 'https://aceleracionmap.com'), 'URL del formulario oficial de postulación', 'url', ['ayuda' => 'Los botones agregan UTM automáticamente para medir de dónde viene cada postulación.']) ?>
    <?= campo_admin('conv_generacion_nueva', ajuste('conv_generacion_nueva', '7'), 'Número de la nueva generación (estado «Nueva generación»)', 'number', ['min' => 1, 'max' => 30]) ?>
    <p><small>Los textos, botones y stickers de cada estado se editan en <a href="/admin/paginas.php?p=convocatoria#estados-banner-y-landing">Páginas › Convocatoria › Estados</a>.</small></p>
    <button class="adm-btn" type="submit">Guardar</button>
</form>

<section class="adm-tarjeta adm-tarjeta--azul">
    <h2>Así se ve ahora</h2>
    <p class="adm-grande"><?= e(ESTADOS_CONVOCATORIA[$cv['estado']]) ?></p>
    <p><span class="adm-sticker"><?= e($cv['sticker']) ?></span></p>
    <p><?= e($cv['texto']) ?></p>
    <p><span class="adm-btn adm-btn--lima"><?= e($cv['cta']) ?> →</span></p>
    <p><small>Destino del botón: <?= e($cv['url']) ?></small></p>
    <p><a class="adm-btn adm-btn--borde" href="/convocatoria" target="_blank" rel="noopener">Ver landing ↗</a></p>
</section>
</div>
<?php admin_fin();
