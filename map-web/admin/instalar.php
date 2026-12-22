<?php
/**
 * MAP · Instalador del esquema.
 * Solo funciona si la base está vacía (no existe la tabla usuarios): crea las tablas
 * y los datos iniciales desde sql/schema.sql. Útil cuando phpMyAdmin no está disponible.
 */
require_once __DIR__ . '/inc/auth.php';

if (tablas_instaladas()) redirigir('/admin/login.php');

$error = '';
$hechas = 0;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!csrf_ok()) {
        $error = 'La sesión expiró. Vuelve a intentarlo.';
    } else {
        $sql = (string)@file_get_contents(ROOT . '/sql/schema.sql');
        // Quita comentarios de línea y separa por ";" al final de línea.
        $sql = preg_replace('/^\s*--.*$/m', '', $sql);
        $sentencias = array_filter(array_map('trim', preg_split('/;\s*$/m', $sql)));
        if (!$sentencias) {
            $error = 'No se encontró sql/schema.sql en el servidor.';
        } else {
            try {
                foreach ($sentencias as $s) { db()->exec($s); $hechas++; }
                flash('ok', 'Tablas creadas. Ahora crea el primer administrador.');
                redirigir('/admin/login.php');
            } catch (PDOException $e) {
                error_log('MAP instalar: ' . $e->getMessage());
                $error = 'Falló la sentencia ' . ($hechas + 1) . ': ' . $e->getMessage();
            }
        }
    }
}

admin_inicio('Instalar base de datos');
?>
<div class="adm-login">
    <p class="adm-marca adm-marca--grande">MAP <span>admin</span></p>
    <form method="post" class="adm-tarjeta">
        <?= csrf_campo() ?>
        <h1>Instalar base de datos</h1>
        <p>El sitio ya se conecta a la base <strong><?= e(DB_NAME) ?></strong>, pero todavía no tiene tablas.
           Este paso las crea y carga los datos iniciales (preguntas frecuentes, ajustes y galería).</p>
        <?php if ($error): ?><p class="aviso aviso--error"><?= e($error) ?></p><?php endif; ?>
        <button type="submit" class="adm-btn">Crear tablas</button>
    </form>
</div>
<?php admin_fin();
