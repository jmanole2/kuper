# MAP Web 2027 · México Accelerator Programme

Sitio en PHP 8 + MySQL/MariaDB, sin framework. Todo el contenido se edita desde `/admin`.

## Estructura

```
config/       config.php (no se sube), contenidos.php (textos editables), colecciones.php
modules/      init.php, db.php, funciones.php, componentes.php, seo.php, ss.php, header.php, footer.php
admin/        panel (login, páginas, colecciones, convocatoria, mensajes, usuarios, ajustes)
api/form.php  formularios (contacto, alianzas, newsletter, interés)
assets/       css, js, img
uploads/      archivos subidos desde el admin (PHP desactivado)
sql/          schema.sql
```

Cada página sigue el mismo patrón:

```php
<?php require_once __DIR__ . '/modules/init.php';
$pagina = 'inicio';
$seo = [...];
require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/seo.php'; ?>
    <!-- Styles & JS -->
    <?php require_once $_SERVER['DOCUMENT_ROOT'] . '/modules/ss.php'; ?>
```

## Instalación (DreamHost)

1. Crear la base de datos MySQL en el panel e importar `sql/schema.sql`.
2. Copiar `config/config.example.php` a `config/config.php` y llenar DB, `SITE_URL` (`https://aceleracionmap.mx`) y `ENTORNO = 'produccion'`.
3. Subir todo a la raíz del dominio (Apache lee `.htaccess`).
4. Abrir `/admin/login.php`: si no hay usuarios, pide crear el primer administrador.
5. En **Ajustes**: correos de notificación, redes, ID de GA4 y verificación de Search Console.
6. En Search Console: enviar `/sitemap.xml`.

Con `ENTORNO = 'desarrollo'` el `robots.txt` bloquea todo (útil para staging).

## Desarrollo local

```bash
php -S localhost:8000 -t . router.php
```

`router.php` imita las reglas del `.htaccess` (URLs limpias, sitemap, robots, carpetas bloqueadas).

## Galería

En el admin: **Galería**. Cada imagen lleva descripción (texto alternativo), empresa y si se anima como sticker. Las imágenes iniciales viven en `assets/img/galeria/` y se cargan con `sql/schema.sql`. La página pública es `/galeria`; una tira animada aparece en Inicio.

## Directorio de empresas

En el admin: **Empresas → Importar CSV**, con el CSV que se exporta de la hoja "Directorio de empresas sociales". Si una empresa ya existe (por nombre) se actualiza; las nuevas entran como borrador.
