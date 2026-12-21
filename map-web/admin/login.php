<?php
require_once __DIR__ . '/inc/auth.php';

if (usuario()) redirigir('/admin/');

$hayUsuarios = (int)valor('SELECT COUNT(*) FROM usuarios') > 0;
$ip = $_SERVER['REMOTE_ADDR'] ?? '';
$error = '';
$volver = (string)($_GET['volver'] ?? '/admin/');
if (!str_starts_with($volver, '/admin')) $volver = '/admin/';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();

    if (!$hayUsuarios) {
        // Primer acceso: crear el administrador principal
        $nombre = trim((string)($_POST['nombre'] ?? ''));
        $email = mb_strtolower(trim((string)($_POST['email'] ?? '')));
        $clave = (string)($_POST['clave'] ?? '');
        if ($nombre === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) $error = 'Escribe nombre y correo válidos.';
        elseif (mb_strlen($clave) < 10) $error = 'La contraseña debe tener al menos 10 caracteres.';
        else {
            q('INSERT INTO usuarios (nombre, email, clave, rol) VALUES (?, ?, ?, "admin")', [$nombre, $email, password_hash($clave, PASSWORD_DEFAULT)]);
            session_regenerate_id(true);
            $_SESSION['uid'] = (int)db()->lastInsertId();
            $_SESSION['ultimo_mov'] = time();
            flash('ok', 'Administrador creado. Bienvenida/o al panel.');
            redirigir('/admin/');
        }
    } else {
        $intentos = (int)valor('SELECT COUNT(*) FROM intentos_login WHERE ip = ? AND creado > (NOW() - INTERVAL 15 MINUTE)', [$ip]);
        if ($intentos >= 8) {
            $error = 'Demasiados intentos. Espera 15 minutos.';
        } else {
            $u = fila('SELECT * FROM usuarios WHERE email = ? AND activo = 1', [mb_strtolower(trim((string)($_POST['email'] ?? '')))]);
            if ($u && password_verify((string)($_POST['clave'] ?? ''), $u['clave'])) {
                if (password_needs_rehash($u['clave'], PASSWORD_DEFAULT)) {
                    q('UPDATE usuarios SET clave = ? WHERE id = ?', [password_hash((string)$_POST['clave'], PASSWORD_DEFAULT), $u['id']]);
                }
                q('DELETE FROM intentos_login WHERE ip = ?', [$ip]);
                q('UPDATE usuarios SET ultimo_acceso = NOW() WHERE id = ?', [$u['id']]);
                session_regenerate_id(true);
                $_SESSION['uid'] = (int)$u['id'];
                $_SESSION['ultimo_mov'] = time();
                redirigir($volver);
            }
            q('INSERT INTO intentos_login (ip) VALUES (?)', [$ip]);
            q('DELETE FROM intentos_login WHERE creado < (NOW() - INTERVAL 1 DAY)');
            $error = 'Correo o contraseña incorrectos.';
        }
    }
}

admin_inicio($hayUsuarios ? 'Entrar' : 'Crear administrador');
?>
<div class="adm-login">
    <p class="adm-marca adm-marca--grande">MAP <span>admin</span></p>
    <form method="post" class="adm-tarjeta">
        <?= csrf_campo() ?>
        <?php if (!$hayUsuarios): ?>
            <h1>Crear administrador</h1>
            <p>Es el primer acceso. Crea la cuenta principal del panel.</p>
            <div class="campo"><label for="nombre">Nombre</label><input id="nombre" name="nombre" required autocomplete="name"></div>
        <?php else: ?>
            <h1>Entrar al panel</h1>
        <?php endif; ?>
        <?php if ($error): ?><p class="aviso aviso--error"><?= e($error) ?></p><?php endif; ?>
        <div class="campo"><label for="email">Correo</label><input id="email" name="email" type="email" required autocomplete="username" value="<?= e($_POST['email'] ?? '') ?>"></div>
        <div class="campo"><label for="clave">Contraseña</label><input id="clave" name="clave" type="password" required autocomplete="<?= $hayUsuarios ? 'current-password' : 'new-password' ?>"<?= $hayUsuarios ? '' : ' minlength="10"' ?>></div>
        <button class="adm-btn" type="submit"><?= $hayUsuarios ? 'Entrar' : 'Crear y entrar' ?></button>
    </form>
</div>
<?php admin_fin();
