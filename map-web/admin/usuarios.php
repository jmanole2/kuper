<?php
/**
 * Admin · usuarios del panel. Rol admin: todo. Rol editor: contenido y mensajes (sin ajustes ni usuarios).
 * ?yo=1 → cambiar mi propia contraseña (cualquier rol).
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();
$soloYo = isset($_GET['yo']) || $u['rol'] !== 'admin';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();
    $accion = (string)($_POST['accion'] ?? '');

    if ($accion === 'mi_clave') {
        $actual = fila('SELECT clave FROM usuarios WHERE id = ?', [$u['id']]);
        $nueva = (string)($_POST['nueva'] ?? '');
        if (!password_verify((string)($_POST['actual'] ?? ''), $actual['clave'])) flash('error', 'La contraseña actual no coincide.');
        elseif (mb_strlen($nueva) < 10) flash('error', 'La nueva contraseña debe tener al menos 10 caracteres.');
        else { q('UPDATE usuarios SET clave = ? WHERE id = ?', [password_hash($nueva, PASSWORD_DEFAULT), $u['id']]); flash('ok', 'Contraseña actualizada.'); }
        redirigir('/admin/usuarios.php?yo=1');
    }

    if ($u['rol'] !== 'admin') redirigir('/admin/usuarios.php?yo=1');
    $id = (int)($_POST['id'] ?? 0);

    if ($accion === 'crear') {
        $nombre = trim((string)($_POST['nombre'] ?? ''));
        $email = mb_strtolower(trim((string)($_POST['email'] ?? '')));
        $clave = (string)($_POST['clave'] ?? '');
        $rol = ($_POST['rol'] ?? '') === 'admin' ? 'admin' : 'editor';
        if ($nombre === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) flash('error', 'Nombre y correo válidos, por favor.');
        elseif (mb_strlen($clave) < 10) flash('error', 'La contraseña debe tener al menos 10 caracteres.');
        elseif (valor('SELECT id FROM usuarios WHERE email = ?', [$email])) flash('error', 'Ese correo ya tiene cuenta.');
        else { q('INSERT INTO usuarios (nombre, email, clave, rol) VALUES (?,?,?,?)', [$nombre, $email, password_hash($clave, PASSWORD_DEFAULT), $rol]); flash('ok', 'Usuario creado. Comparte la contraseña por un canal seguro.'); }
    } elseif ($accion === 'activo' && $id !== $u['id']) {
        q('UPDATE usuarios SET activo = 1 - activo WHERE id = ?', [$id]);
        flash('ok', 'Acceso actualizado.');
    } elseif ($accion === 'rol' && $id !== $u['id']) {
        q('UPDATE usuarios SET rol = IF(rol = "admin", "editor", "admin") WHERE id = ?', [$id]);
        flash('ok', 'Rol actualizado.');
    } elseif ($accion === 'reset') {
        $clave = (string)($_POST['clave'] ?? '');
        if (mb_strlen($clave) < 10) flash('error', 'La contraseña debe tener al menos 10 caracteres.');
        else { q('UPDATE usuarios SET clave = ? WHERE id = ?', [password_hash($clave, PASSWORD_DEFAULT), $id]); flash('ok', 'Contraseña restablecida.'); }
    }
    redirigir('/admin/usuarios.php');
}

admin_inicio($soloYo ? 'Mi contraseña' : 'Usuarios', $soloYo ? '' : 'usuarios');

if (!$soloYo):
    $usuarios = filas('SELECT * FROM usuarios ORDER BY activo DESC, nombre');
?>
<div class="adm-tabla-envoltura">
<table class="adm-tabla">
    <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Último acceso</th><th>Acceso</th><th>Restablecer contraseña</th></tr></thead>
    <tbody>
    <?php foreach ($usuarios as $x): $yo = $x['id'] == $u['id']; ?>
        <tr class="<?= $x['activo'] ? '' : 'inactivo' ?>">
            <td><strong><?= e($x['nombre']) ?></strong><?= $yo ? ' (tú)' : '' ?></td>
            <td><?= e($x['email']) ?></td>
            <td><?php if ($yo): ?><?= e($x['rol']) ?><?php else: ?>
                <form method="post"><?= csrf_campo() ?><input type="hidden" name="id" value="<?= (int)$x['id'] ?>"><input type="hidden" name="accion" value="rol"><button type="submit" class="badge" title="Cambiar rol"><?= e($x['rol']) ?></button></form>
            <?php endif; ?></td>
            <td><small><?= $x['ultimo_acceso'] ? e(date('d/m/Y H:i', strtotime($x['ultimo_acceso']))) : '—' ?></small></td>
            <td><?php if (!$yo): ?>
                <form method="post"><?= csrf_campo() ?><input type="hidden" name="id" value="<?= (int)$x['id'] ?>"><input type="hidden" name="accion" value="activo"><button type="submit" class="badge badge--<?= $x['activo'] ? 'pub' : 'borrador' ?>"><?= $x['activo'] ? 'Activo' : 'Sin acceso' ?></button></form>
            <?php endif; ?></td>
            <td>
                <form method="post" class="adm-en-linea"><?= csrf_campo() ?><input type="hidden" name="id" value="<?= (int)$x['id'] ?>"><input type="hidden" name="accion" value="reset">
                    <input type="password" name="clave" minlength="10" placeholder="Nueva (mín. 10)" autocomplete="new-password" aria-label="Nueva contraseña"><button type="submit">Cambiar</button></form>
            </td>
        </tr>
    <?php endforeach; ?>
    </tbody>
</table>
</div>

<form method="post" class="adm-form adm-tarjeta">
    <?= csrf_campo() ?><input type="hidden" name="accion" value="crear">
    <h2>Nuevo usuario</h2>
    <div class="adm-fila">
        <div class="campo"><label for="n">Nombre</label><input id="n" name="nombre" required></div>
        <div class="campo"><label for="m">Correo</label><input id="m" name="email" type="email" required></div>
        <div class="campo"><label for="k">Contraseña inicial</label><input id="k" name="clave" type="password" minlength="10" required autocomplete="new-password"></div>
        <div class="campo"><label for="r">Rol</label><select id="r" name="rol"><option value="editor">Editor (contenido y mensajes)</option><option value="admin">Administrador (todo)</option></select></div>
    </div>
    <button class="adm-btn" type="submit">Crear usuario</button>
</form>
<?php endif; ?>

<form method="post" class="adm-form adm-tarjeta">
    <?= csrf_campo() ?><input type="hidden" name="accion" value="mi_clave">
    <h2>Cambiar mi contraseña</h2>
    <div class="adm-fila">
        <div class="campo"><label for="a">Contraseña actual</label><input id="a" name="actual" type="password" required autocomplete="current-password"></div>
        <div class="campo"><label for="nv">Nueva contraseña (mín. 10)</label><input id="nv" name="nueva" type="password" minlength="10" required autocomplete="new-password"></div>
    </div>
    <button class="adm-btn" type="submit">Actualizar</button>
</form>
<?php admin_fin();
