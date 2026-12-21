<?php
/**
 * Admin · editar textos, imágenes y SEO de cada página (según config/contenidos.php).
 */
require_once __DIR__ . '/inc/auth.php';
$u = requiere_login();

$p = (string)($_GET['p'] ?? '');
if (!isset($CONTENIDOS[$p])) {
    admin_inicio('Páginas');
    echo '<div class="adm-grid">';
    foreach ($CONTENIDOS as $k => $pg) {
        echo '<a class="adm-tarjeta adm-tarjeta--enlace" href="/admin/paginas.php?p=' . e($k) . '"><h2>' . e($pg['titulo']) . '</h2><small>' . e($pg['ruta'] ?? 'Todo el sitio') . '</small></a>';
    }
    echo '</div>';
    admin_fin();
    exit;
}
$pg = $CONTENIDOS[$p];

/* ---------- Guardar ---------- */
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verificar_post();
    $errores = [];
    $guardar = function (string $clave, $valor, $defecto) use ($p, $u) {
        $valor = is_array($valor) ? json_encode(array_values($valor), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : (string)$valor;
        $def = is_array($defecto) ? json_encode(array_values($defecto), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : (string)$defecto;
        if ($valor === $def) {
            q('DELETE FROM contenidos WHERE pagina = ? AND clave = ?', [$p, $clave]); // igual al original: se usa el texto V04
        } else {
            q('INSERT INTO contenidos (pagina, clave, valor, actualizado_por) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor), actualizado_por = VALUES(actualizado_por)', [$p, $clave, $valor, $u['id']]);
        }
    };

    foreach ($pg['secciones'] as $campos) {
        foreach ($campos as $clave => $def) {
            [$etq, $tipo] = $def;
            $defecto = $def[2] ?? '';
            try {
                if ($tipo === 'items') {
                    if (empty($_POST['items_ok'][$clave])) continue; // el bloque no vino en el formulario: no tocar
                    $filas = [];
                    foreach ((array)($_POST['items'][$clave] ?? []) as $idx => $row) {
                        $item = [];
                        foreach ($def[3]['sub'] as $sub => [$subEtq, $subTipo]) {
                            $val = trim((string)($row[$sub] ?? ''));
                            if (in_array($subTipo, ['image', 'file'], true)) {
                                $val = valor_archivo("items[$clave][$idx][$sub]", $val, $subTipo, archivo_anidado('archivo_items', [$clave, $idx, $sub]));
                            }
                            $item[$sub] = $val;
                        }
                        if (implode('', $item) !== '') $filas[] = $item;
                    }
                    $guardar($clave, $filas, $defecto);
                } elseif (!array_key_exists($clave, $_POST)) {
                    continue; // campo ausente: se conserva lo guardado
                } elseif (in_array($tipo, ['image', 'file'], true)) {
                    $guardar($clave, valor_archivo($clave, (string)($_POST[$clave] ?? ''), $tipo, $_FILES['archivo_' . $clave] ?? null), $defecto);
                } else {
                    $val = str_replace("\r\n", "\n", trim((string)($_POST[$clave] ?? '')));
                    $guardar($clave, $val, $defecto);
                }
            } catch (RuntimeException $ex) {
                $errores[] = $etq . ': ' . $ex->getMessage();
            }
        }
    }
    flash($errores ? 'error' : 'ok', $errores ? 'Se guardó, con avisos: ' . implode(' · ', $errores) : 'Cambios guardados. Ya están en el sitio.');
    redirigir('/admin/paginas.php?p=' . urlencode($p) . (isset($_POST['seccion']) ? '#' . urlencode((string)$_POST['seccion']) : ''));
}

/* ---------- Formulario ---------- */
$guardados = contenidos_de($p);

/** Fila de un campo repetible. */
function fila_item(string $clave, $idx, array $sub, array $row): string
{
    $html = '<div class="adm-item" data-item><div class="adm-item__campos">';
    foreach ($sub as $s => [$etq, $tipo]) {
        $nombre = "items[$clave][$idx][$s]";
        $html .= campo_admin($nombre, $row[$s] ?? '', $etq, $tipo, ['file_name' => "archivo_items[$clave][$idx][$s]"], "{$clave}_{$idx}_{$s}");
    }
    $html .= '</div><div class="adm-item__acciones">'
        . '<button type="button" data-subir title="Subir">↑</button><button type="button" data-bajar title="Bajar">↓</button>'
        . '<button type="button" data-quitar-item title="Quitar" class="peligro">✕</button></div></div>';
    return $html;
}

admin_inicio($pg['titulo'], 'pag-' . $p);
?>
<p class="adm-ayuda">
    <?php if ($pg['ruta']): ?><a href="<?= e($pg['ruta']) ?>" target="_blank" rel="noopener">Ver página ↗</a> · <?php endif; ?>
    Escribe <code>[[texto]]</code> para pintar una palabra con el color de resaltado. Separa párrafos con una línea en blanco.
    Si un campo queda igual al texto original (documento maestro V04), el sitio usa el original.
</p>

<form method="post" enctype="multipart/form-data" class="adm-form" data-aviso-cambios>
    <?= csrf_campo() ?>
    <nav class="adm-indice" aria-label="Secciones">
        <?php foreach (array_keys($pg['secciones']) as $sec): ?><a href="#<?= e(slugify($sec)) ?>"><?= e($sec) ?></a><?php endforeach; ?>
    </nav>

    <?php foreach ($pg['secciones'] as $sec => $campos): ?>
        <fieldset class="adm-seccion" id="<?= e(slugify($sec)) ?>">
            <legend><?= e($sec) ?></legend>
            <?php foreach ($campos as $clave => $def):
                [$etq, $tipo] = $def;
                $defecto = $def[2] ?? '';
                $valor = c($p, $clave);
                $cambiado = array_key_exists($clave, $guardados);
                if ($tipo === 'items'): $sub = $def[3]['sub']; ?>
                    <div class="adm-items" data-items="<?= e($clave) ?>">
                        <input type="hidden" name="items_ok[<?= e($clave) ?>]" value="1">
                        <p class="adm-items__titulo"><?= e($etq) ?><?= $cambiado ? ' <span class="badge">editado</span>' : '' ?></p>
                        <div class="adm-items__lista" data-lista>
                            <?php foreach ($valor as $i => $row) echo fila_item($clave, $i, $sub, $row); ?>
                        </div>
                        <template data-plantilla><?= fila_item($clave, '__i__', $sub, []) ?></template>
                        <button type="button" class="adm-btn adm-btn--borde" data-agregar>+ Agregar</button>
                    </div>
                <?php else: ?>
                    <div class="adm-campo-envoltura<?= $cambiado ? ' editado' : '' ?>">
                        <?= campo_admin($clave, $valor, $etq, $tipo, ['max' => $clave === 'seo_titulo' ? 60 : ($clave === 'seo_descripcion' ? 160 : 0)]) ?>
                        <?php if ($cambiado && in_array($tipo, ['text', 'textarea', 'url'], true) && $defecto !== ''): ?>
                            <button type="button" class="adm-restaurar" data-restaurar="<?= e($clave) ?>" data-defecto="<?= e($defecto) ?>">Restaurar texto original</button>
                        <?php endif; ?>
                    </div>
                <?php endif; ?>
            <?php endforeach; ?>
        </fieldset>
    <?php endforeach; ?>

    <div class="adm-barra-guardar">
        <button class="adm-btn" type="submit">Guardar cambios</button>
    </div>
</form>
<?php admin_fin();
