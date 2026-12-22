<?php
/**
 * MAP · Colecciones administrables (registros que se agregan, editan y borran).
 *
 * Cada campo: 'columna' => [Etiqueta, tipo, opciones]
 * Tipos: text · textarea · number · url · email · date · bool · image · file · select · checks · slug · empresa
 * 'lista' = columnas que se ven en el listado del admin. 'orden' = ORDER BY del sitio y del admin.
 * Todas las tablas tienen además: id, publicado, orden, creado, actualizado (ver sql/schema.sql).
 */

const AMBITOS = ['Empleo inclusivo', 'Agricultura inclusiva y regenerativa', 'Economía circular inclusiva'];

const ESTADOS_MX = ['Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas', 'Chihuahua',
    'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México', 'Guanajuato', 'Guerrero', 'Hidalgo',
    'Jalisco', 'Michoacán', 'Morelos', 'Nayarit', 'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo',
    'San Luis Potosí', 'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas', 'Nacional'];

const TIPOS_HISTORIA = [
    'historia' => 'Historias de impacto', 'video' => 'Videoteca', 'podcast' => 'Podcast', 'alumni' => 'Alumni Visits',
    'field' => 'Field Visits', 'comunidad' => 'Comunidad MAP', 'medios' => 'MAP en los medios', 'conocimiento' => 'Conocimiento',
];

$COLECCIONES = [

'empresas' => [
    'titulo' => 'Empresas sociales', 'singular' => 'empresa', 'ruta' => '/empresas-sociales/',
    'lista' => ['logo', 'nombre', 'generacion', 'estado', 'ambito'], 'orden' => 'destacada DESC, orden ASC, nombre ASC',
    'campos' => [
        'nombre'        => ['Nombre de la empresa', 'text', ['requerido' => true]],
        'slug'          => ['URL (se genera del nombre)', 'slug', ['de' => 'nombre']],
        'descripcion'   => ['Descripción breve (tarjeta, máx. 160 caracteres)', 'textarea', ['max' => 160]],
        'generacion'    => ['Generación MAP', 'number', ['min' => 1, 'max' => 20]],
        'estado'        => ['Estado (territorio)', 'select', ['opciones' => ESTADOS_MX]],
        'sector'        => ['Sector', 'text', []],
        'ambito'        => ['Ámbito de impacto principal', 'select', ['opciones' => AMBITOS]],
        'ambitos_otros' => ['Otros ámbitos', 'checks', ['opciones' => AMBITOS]],
        'reto'          => ['Reto social o socioambiental', 'textarea', []],
        'solucion'      => ['Solución y modelo de negocio', 'textarea', []],
        'beneficiarios' => ['Personas o comunidades beneficiarias', 'textarea', []],
        'evidencia'     => ['Evidencia de impacto (dato)', 'textarea', []],
        'evidencia_fecha'  => ['Fecha del dato', 'text', ['ayuda' => 'Ej. noviembre 2025']],
        'evidencia_fuente' => ['Fuente del dato', 'text', []],
        'trayectoria'   => ['Trayectoria en MAP', 'textarea', []],
        'video'         => ['Video (URL de YouTube)', 'url', []],
        'sitio'         => ['Sitio web oficial', 'url', []],
        'contacto'      => ['Contacto para colaboración (correo o URL)', 'text', []],
        'logo'          => ['Logo', 'image', []],
        'foto'          => ['Foto principal (horizontal)', 'image', []],
        'foto_autorizada' => ['Foto con autorización de uso', 'bool', []],
        'destacada'     => ['Destacar en Inicio', 'bool', []],
    ],
],

'historias' => [
    'titulo' => 'MAP en movimiento', 'singular' => 'contenido', 'ruta' => '/historias/',
    'lista' => ['imagen', 'titulo', 'tipo', 'fecha'], 'orden' => 'fecha DESC, id DESC',
    'campos' => [
        'titulo'     => ['Título', 'text', ['requerido' => true]],
        'slug'       => ['URL (se genera del título)', 'slug', ['de' => 'titulo']],
        'tipo'       => ['Categoría', 'select', ['opciones' => TIPOS_HISTORIA]],
        'fecha'      => ['Fecha de publicación', 'date', []],
        'resumen'    => ['Resumen (tarjeta y SEO)', 'textarea', ['max' => 200]],
        'cuerpo'     => ['Texto completo (párrafos separados por línea en blanco)', 'textarea', ['alto' => 14]],
        'imagen'     => ['Imagen principal', 'image', []],
        'video'      => ['Video (URL de YouTube)', 'url', []],
        'audio_url'  => ['Podcast (URL de Spotify, Apple o similar)', 'url', []],
        'episodio'   => ['Número de episodio (podcast)', 'text', []],
        'enlace_externo' => ['Enlace externo (nota en medios)', 'url', []],
        'medio'      => ['Medio (MAP en los medios)', 'text', []],
        'empresa_id' => ['Empresa relacionada', 'empresa', []],
        'generacion' => ['Generación', 'number', ['min' => 1, 'max' => 20]],
        'ambito'     => ['Ámbito de impacto', 'select', ['opciones' => AMBITOS]],
        'pilar'      => ['Pilar editorial', 'select', ['opciones' => ['Social Enterprises', 'Partnerships', 'Ecosystem Building']]],
        'destacada'  => ['Destacar en Inicio', 'bool', []],
    ],
],

'reportes' => [
    'titulo' => 'Reportes y publicaciones', 'singular' => 'reporte', 'ruta' => null,
    'lista' => ['titulo', 'anio', 'fuente'], 'orden' => 'anio DESC, orden ASC',
    'campos' => [
        'titulo'  => ['Título', 'text', ['requerido' => true]],
        'anio'    => ['Año', 'number', ['min' => 2000, 'max' => 2100]],
        'fuente'  => ['Fuente / autoría', 'text', []],
        'resumen' => ['Descripción breve', 'textarea', []],
        'archivo' => ['Archivo PDF', 'file', []],
        'url'     => ['O enlace externo', 'url', []],
        'portada' => ['Portada', 'image', []],
        'destacada' => ['Mostrar en Inicio', 'bool', []],
    ],
],

'faqs' => [
    'titulo' => 'Preguntas frecuentes', 'singular' => 'pregunta', 'ruta' => null,
    'lista' => ['pregunta', 'grupo'], 'orden' => 'grupo ASC, orden ASC, id ASC',
    'campos' => [
        'pregunta'  => ['Pregunta', 'text', ['requerido' => true]],
        'respuesta' => ['Respuesta', 'textarea', ['requerido' => true]],
        'grupo'     => ['Grupo', 'select', ['opciones' => ['¿Tu empresa tiene el perfil?', 'Acompañamiento y postulación']]],
    ],
],

'equipo' => [
    'titulo' => 'Equipo y mentores', 'singular' => 'persona', 'ruta' => null,
    'lista' => ['foto', 'nombre', 'rol', 'tipo'], 'orden' => 'tipo ASC, orden ASC, nombre ASC',
    'campos' => [
        'nombre'    => ['Nombre', 'text', ['requerido' => true]],
        'rol'       => ['Cargo o rol', 'text', []],
        'tipo'      => ['Grupo', 'select', ['opciones' => ['Equipo MAP', 'Lead Mentors', 'Thought Partners', 'Especialistas']]],
        'semblanza' => ['Semblanza (aprobada)', 'textarea', []],
        'foto'      => ['Foto (cuadrada)', 'image', []],
        'linkedin'  => ['LinkedIn', 'url', []],
    ],
],

'aliados' => [
    'titulo' => 'Aliados', 'singular' => 'aliado', 'ruta' => null,
    'lista' => ['logo', 'nombre', 'rol'], 'orden' => 'orden ASC, nombre ASC',
    'campos' => [
        'nombre' => ['Nombre', 'text', ['requerido' => true]],
        'rol'    => ['Rol en el MAP', 'text', []],
        'logo'   => ['Logo autorizado', 'image', []],
        'url'    => ['Sitio web', 'url', []],
    ],
],

'galeria' => [
    'titulo' => 'Galería', 'singular' => 'imagen', 'ruta' => null,
    'lista' => ['imagen', 'empresa', 'titulo'], 'orden' => 'orden ASC, id ASC',
    'campos' => [
        'imagen'     => ['Imagen', 'image', ['requerido' => true, 'ayuda' => 'PNG o WebP recortado con fondo transparente (estilo sticker). Máx. 900 px de lado.']],
        'titulo'     => ['Descripción', 'text', ['requerido' => true, 'ayuda' => 'Qué se ve en la imagen. Es el texto alternativo para Google y lectores de pantalla.']],
        'empresa'    => ['Empresa', 'text', ['ayuda' => 'Nombre visible. Las imágenes se agrupan por este nombre en los filtros.']],
        'empresa_id' => ['Ficha del directorio', 'empresa', ['ayuda' => 'Opcional. Si la empresa ya está publicada en el directorio, el visor enlaza a su ficha.']],
        'sticker'    => ['Animación', 'bool', ['ayuda' => 'Si está activo, la imagen flota suavemente.']],
    ],
],

];
