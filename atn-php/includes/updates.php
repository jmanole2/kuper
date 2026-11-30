<?php
/**
 * Actualizaciones de contenido por versión. Se aplican una sola vez, automáticamente,
 * la siguiente vez que alguien abre el sitio (útil si el sitio ya estaba instalado).
 */

function run_updates(): void
{
    $meta = doc('meta');
    $v = (int) ($meta['version'] ?? 0);
    $start = $v;
    if ($v < 1) {
        apply_materials_v1();
        $v = 1;
    }
    if ($v !== $start) {
        doc_save('meta', 'meta', ['version' => $v, 'updated' => date('c')]);
    }
}

/**
 * v1 — Materiales del cliente (hoja "Materiales Página Web"):
 * manual de marca, logos, fotos reales, enlaces de convocatoria, WhatsApp, redes,
 * menú, aliados, aviso de privacidad, quejas y recetario.
 */
function apply_materials_v1(): void
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $img = function (string $path, string $alt): int {
            static $cache = [];
            return $cache[$path] ??= media_store(ROOT . '/' . $path, basename($path), $alt, false);
        };
        $foto = fn(string $n, string $alt) => $img("includes/seed/fotos/{$n}.jpg", $alt);
        $brand = fn(string $n, string $alt) => $img("assets/brand/{$n}.png", $alt);

        $logo = $brand('logo-negocio-h', 'Amasando tu negocio');
        $logoW = $brand('logo-negocio-h-blanco', 'Amasando tu negocio');
        $logoV = $brand('logo-negocio-v', 'Amasando tu negocio');
        $logoVW = $brand('logo-negocio-v-blanco', 'Amasando tu negocio');
        $logoIdeasVW = $brand('logo-ideas-v-blanco', 'Amasando tus ideas');
        $lesaffre = $brand('lesaffre', 'Lesaffre');
        $nv = $brand('new-ventures', 'New Ventures');

        $festejo = $foto('grupo-festejo', 'Generación de Amasando Tu Negocio celebrando al terminar el programa');
        $cocina = $foto('grupo-cocina', 'Panaderos y panaderas en el Baking Center con sus panes');
        $exterior = $foto('grupo-exterior', 'Participantes de Amasando Tu Negocio en el Baking Center de Lesaffre');
        $banner = $foto('banner-chefs', 'Panaderos frente al banner de Amasando Tu Negocio');
        $taller = $foto('taller-sanblas', 'Taller de panificación con San Blas');
        $zoom = $foto('zoom-ideas', 'Sesión en línea del programa Amasando Tu Negocio Ideas');
        $batidora = $foto('chef-batidora', 'Panadero en el Baking Center de Lesaffre');
        $panes = $foto('chef-panes', 'Chef del Baking Center con panes artesanales');
        $certificados = $foto('grupo-certificados', 'Panaderos con sus certificados de participación');
        $cena = $foto('cena-grupo', 'Cena de la comunidad Amasando Tu Negocio');
        $cenaSB = $foto('cena-sanblas', 'Encuentro de la comunidad con San Blas');
        $retrato = $foto('chef-retrato', 'Mentor del programa en el Baking Center');
        $baking = $foto('baking-center', 'Equipo en el Baking Center de Lesaffre');

        $forms = [
            'fortalecimiento' => 'https://docs.google.com/forms/d/e/1FAIpQLSelyOEQf0DDXttu3HX_KsI8TmIIpAIdUyIZq6gS4YxdanCAVA/viewform',
            'ideas' => 'https://newventures.typeform.com/to/qb7CXQJt',
        ];
        $mapUrl = 'https://maps.app.goo.gl/5XaD1JmW4ryyASdR6';
        $recetarios = [
            ['image' => null, 'title' => 'Recetario 2025', 'subtitle' => 'Generación 3', 'file' => null, 'fileUrl' => '', 'downloadLabel' => 'Descargar'],
            ['image' => null, 'title' => 'Recetario 2026', 'subtitle' => 'Generación 4', 'file' => null, 'fileUrl' => 'https://drive.google.com/file/d/1ZuRQiVqHjyWwu8J_bOy-4Vv_52MP_rdg/view', 'downloadLabel' => 'Descargar'],
        ];
        $setMap = function (array $map) use ($mapUrl): array {
            $map['image'] = null;
            $map['embedUrl'] = '';
            $map['primaryButton'] = ['label' => 'Ver mapa', 'url' => $mapUrl];
            $map['secondaryButton'] = ['label' => 'Conoce los programas', 'url' => '/fortalecimiento'];
            return $map;
        };

        // ---------- Configuración ----------
        $s = doc('settings');
        $s['logo'] = $logo;
        $s['logoLight'] = $logoW;
        $s['nav'] = [
            ['label' => 'Inicio', 'url' => '/'],
            ['label' => 'Fortalecimiento', 'url' => '/fortalecimiento'],
            ['label' => 'Ideas', 'url' => '/ideas'],
            ['label' => 'Comunidad', 'url' => '/comunidad'],
            ['label' => 'Lesaffre', 'url' => 'https://lesaffre.com.mx/'],
            ['label' => 'San Blas', 'url' => 'https://www.laitaliana.com.mx/producto/harina-de-trigo-san-blas-3/'],
        ];
        $s['allies'] = [
            ['heading' => 'Un programa de', 'name' => 'Lesaffre', 'logo' => $lesaffre, 'background' => null, 'url' => 'https://lesaffre.com.mx/'],
            ['heading' => 'En colaboración con', 'name' => 'San Blas', 'logo' => null, 'background' => null, 'url' => 'https://www.laitaliana.com.mx/producto/harina-de-trigo-san-blas-3/'],
            ['heading' => 'Implementado por', 'name' => 'New Ventures', 'logo' => $nv, 'background' => null, 'url' => 'https://nvgroup.org/'],
        ];
        $s['whatsapp'] = ['number' => '5215548198218', 'message' => 'Hola, necesito informes sobre el programa Amasando Tu Negocio'];
        $s['footerLinks'] = [
            ['label' => 'Aviso de Privacidad', 'url' => 'https://drive.google.com/file/d/1Qidihz-9-V9-ppkzTKjgGsyvWwHSvLWa/view'],
            ['label' => 'Quejas y Sugerencias', 'url' => 'https://drive.google.com/file/d/1fWgKSSlwbi3n549f2AcAfRr6WYz9MhqO/view'],
        ];
        $s['contactTitle'] = 'Contáctanos';
        $s['contactLinks'] = [
            ['label' => 'WhatsApp', 'url' => 'https://wa.me/5215548198218?text=' . rawurlencode('Hola, necesito informes sobre el programa Amasando Tu Negocio')],
            ['label' => 'Página', 'url' => 'https://nvgroup.org/'],
        ];
        $s['social'] = [
            'facebook' => 'https://www.facebook.com/newventuresmx/',
            'linkedin' => '',
            'instagram' => 'https://www.instagram.com/newventuresmx/',
        ];
        $s['defaultImage'] = $festejo;
        doc_save('settings', 'settings', $s);

        // ---------- Inicio ----------
        $h = doc('home');
        $h['hero']['logo'] = $logoV;
        $h['hero']['slides'] = [['image' => $festejo], ['image' => $cocina], ['image' => $exterior], ['image' => $banner]];
        $h['about']['image'] = $taller;
        $h['map'] = $setMap($h['map'] ?? []);
        $h['programs'] = [
            ['image' => $zoom, 'question' => '¿Quieres iniciar un negocio de pan?', 'cta' => ['label' => 'Conoce Amasando Ideas', 'url' => '/ideas']],
            ['image' => $batidora, 'question' => '¿Buscas fortalecer y hacer crecer tu panadería?', 'cta' => ['label' => 'Conoce Amasando tu Negocio Fortalecimiento', 'url' => '/fortalecimiento']],
        ];
        $h['recetario']['items'] = $recetarios;
        $h['seo']['image'] = $festejo;
        doc_save('home', 'home', $h);

        // ---------- Comunidad ----------
        $c = doc('comunidad');
        $c['hero']['poster'] = $certificados;
        $c['map'] = $setMap($c['map'] ?? []);
        foreach ($c['testimonials']['items'] ?? [] as $i => $t) {
            $c['testimonials']['items'][$i]['avatar'] = null;
        }
        $c['recetario']['items'] = $recetarios;
        $c['seo']['image'] = $certificados;
        doc_save('comunidad', 'comunidad', $c);

        // ---------- Programas ----------
        $fotos = [
            'fortalecimiento' => ['hero' => $panes, 'logo' => $logoVW, 'intro' => $certificados, 'call' => [$cena, $banner], 'stages' => [$cocina, $retrato, $baking]],
            'ideas' => ['hero' => $exterior, 'logo' => $logoIdeasVW, 'intro' => $zoom, 'call' => [$taller, $batidora], 'stages' => [$zoom, $retrato, $cena]],
        ];
        foreach ($fotos as $slug => $f) {
            if (!doc_exists('programa:' . $slug)) {
                continue;
            }
            $p = doc('programa:' . $slug);
            $p['hero']['background'] = $f['hero'];
            $p['hero']['logo'] = $f['logo'];
            $p['hero']['cta'] = ['label' => 'Aplica a la convocatoria aquí', 'url' => $forms[$slug]];
            $p['intro']['image'] = $f['intro'];
            $p['call']['images'] = array_map(fn($id) => ['image' => $id], $f['call']);
            $p['call']['cta'] = ['label' => 'Aplica a la convocatoria aquí', 'url' => $forms[$slug]];
            foreach ($p['stages']['items'] ?? [] as $i => $st) {
                $p['stages']['items'][$i]['image'] = $f['stages'][$i] ?? $st['image'] ?? null;
            }
            // Quita el texto de relleno del diseño ("Agrega puntos clave…").
            foreach ($p['benefits']['items'] ?? [] as $i => $b) {
                if (strpos((string) ($b['description'] ?? ''), 'Agrega puntos clave') === 0) {
                    $p['benefits']['items'][$i]['description'] = '';
                }
            }
            foreach ($p['testimonials']['items'] ?? [] as $i => $t) {
                $p['testimonials']['items'][$i]['avatar'] = null;
            }
            $p['community']['image'] = $cenaSB;
            $p['seo']['image'] = $f['hero'];
            doc_save('programa:' . $slug, 'programa', $p, (int) ($p['order'] ?? 0));
        }

        // Las páginas de aviso y quejas ahora son los PDFs de Drive: quita las de relleno.
        foreach (['aviso-de-privacidad', 'quejas-y-sugerencias'] as $slug) {
            $pg = doc('pagina:' . $slug);
            if ($pg && strpos((string) ($pg['content'] ?? ''), 'Edita este texto') !== false) {
                doc_delete('pagina:' . $slug);
            }
        }

        // Limpia las imágenes de muestra del diseño original que ya no se usan.
        $stock = ['aliado-rabanos', 'aliado-cerezas', 'aliado-hongos', 'mapa', 'recetario', 'programa-fondo', 'programa-intro',
            'convocatoria-1', 'convocatoria-2', 'foto-fortalecimiento', 'foto-sesiones', 'carrusel-1', 'avatar-1', 'avatar-2', 'avatar-3'];
        $used = media_ids_in_use();
        foreach ($stock as $n) {
            $st = db()->prepare('SELECT id FROM media WHERE original_name = ?');
            $st->execute([$n . '.jpg']);
            foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $id) {
                if (!isset($used[(int) $id])) {
                    media_delete((int) $id);
                }
            }
        }
        $pdo->commit();
    } catch (Throwable $t) {
        $pdo->rollBack();
        throw $t;
    }
}

/** Ids de imágenes/archivos usados en cualquier página o configuración. */
function media_ids_in_use(): array
{
    $keys = ['image', 'logo', 'logoLight', 'background', 'avatar', 'poster', 'defaultImage', 'file', 'videoFile'];
    $used = [];
    $walk = function ($node) use (&$walk, &$used, $keys) {
        if (!is_array($node)) {
            return;
        }
        foreach ($node as $k => $v) {
            if (is_string($k) && in_array($k, $keys, true) && is_int($v)) {
                $used[$v] = true;
            } elseif (is_array($v)) {
                $walk($v);
            }
        }
    };
    foreach (db()->query('SELECT data FROM docs')->fetchAll(PDO::FETCH_COLUMN) as $json) {
        $walk(json_decode($json, true));
    }
    return $used;
}
