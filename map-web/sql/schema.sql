-- MAP · Esquema de base de datos (MySQL 5.7+ / MariaDB 10.3+)
-- Importar en phpMyAdmin o: mysql -u USUARIO -p BASE < sql/schema.sql

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  clave VARCHAR(255) NOT NULL,
  rol ENUM('admin','editor') NOT NULL DEFAULT 'editor',
  activo TINYINT(1) NOT NULL DEFAULT 1,
  ultimo_acceso DATETIME NULL,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS intentos_login (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ip VARCHAR(45) NOT NULL,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (ip, creado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Textos e imágenes de cada página (las claves vienen de config/contenidos.php)
CREATE TABLE IF NOT EXISTS contenidos (
  pagina VARCHAR(40) NOT NULL,
  clave VARCHAR(60) NOT NULL,
  valor MEDIUMTEXT NOT NULL,
  actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  actualizado_por INT UNSIGNED NULL,
  PRIMARY KEY (pagina, clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ajustes generales: convocatoria, redes, analytics, correos
CREATE TABLE IF NOT EXISTS ajustes (
  clave VARCHAR(60) NOT NULL PRIMARY KEY,
  valor TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Formularios: contacto, alianzas, newsletter, registro de interés
CREATE TABLE IF NOT EXISTS mensajes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('contacto','alianza','newsletter','interes') NOT NULL,
  nombre VARCHAR(150) NOT NULL DEFAULT '',
  organizacion VARCHAR(150) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL,
  motivo VARCHAR(120) NOT NULL DEFAULT '',
  mensaje TEXT NULL,
  pagina VARCHAR(190) NOT NULL DEFAULT '',
  ip VARCHAR(45) NOT NULL DEFAULT '',
  leido TINYINT(1) NOT NULL DEFAULT 0,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (tipo, creado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS empresas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(160) NOT NULL,
  slug VARCHAR(180) NOT NULL UNIQUE,
  descripcion VARCHAR(255) NOT NULL DEFAULT '',
  generacion TINYINT UNSIGNED NULL,
  estado VARCHAR(60) NOT NULL DEFAULT '',
  sector VARCHAR(120) NOT NULL DEFAULT '',
  ambito VARCHAR(60) NOT NULL DEFAULT '',
  ambitos_otros VARCHAR(255) NOT NULL DEFAULT '',
  reto TEXT NULL,
  solucion TEXT NULL,
  beneficiarios TEXT NULL,
  evidencia TEXT NULL,
  evidencia_fecha VARCHAR(60) NOT NULL DEFAULT '',
  evidencia_fuente VARCHAR(190) NOT NULL DEFAULT '',
  trayectoria TEXT NULL,
  video VARCHAR(255) NOT NULL DEFAULT '',
  sitio VARCHAR(255) NOT NULL DEFAULT '',
  contacto VARCHAR(190) NOT NULL DEFAULT '',
  logo VARCHAR(255) NOT NULL DEFAULT '',
  foto VARCHAR(255) NOT NULL DEFAULT '',
  foto_autorizada TINYINT(1) NOT NULL DEFAULT 0,
  destacada TINYINT(1) NOT NULL DEFAULT 0,
  publicado TINYINT(1) NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX (publicado, generacion), INDEX (estado), INDEX (ambito)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS historias (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL UNIQUE,
  tipo VARCHAR(20) NOT NULL DEFAULT 'historia',
  fecha DATE NULL,
  resumen VARCHAR(255) NOT NULL DEFAULT '',
  cuerpo MEDIUMTEXT NULL,
  imagen VARCHAR(255) NOT NULL DEFAULT '',
  video VARCHAR(255) NOT NULL DEFAULT '',
  audio_url VARCHAR(255) NOT NULL DEFAULT '',
  episodio VARCHAR(20) NOT NULL DEFAULT '',
  enlace_externo VARCHAR(255) NOT NULL DEFAULT '',
  medio VARCHAR(120) NOT NULL DEFAULT '',
  empresa_id INT UNSIGNED NULL,
  generacion TINYINT UNSIGNED NULL,
  ambito VARCHAR(60) NOT NULL DEFAULT '',
  pilar VARCHAR(40) NOT NULL DEFAULT '',
  destacada TINYINT(1) NOT NULL DEFAULT 0,
  publicado TINYINT(1) NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX (publicado, tipo, fecha), INDEX (empresa_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reportes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(200) NOT NULL,
  anio SMALLINT UNSIGNED NULL,
  fuente VARCHAR(190) NOT NULL DEFAULT '',
  resumen TEXT NULL,
  archivo VARCHAR(255) NOT NULL DEFAULT '',
  url VARCHAR(255) NOT NULL DEFAULT '',
  portada VARCHAR(255) NOT NULL DEFAULT '',
  destacada TINYINT(1) NOT NULL DEFAULT 0,
  publicado TINYINT(1) NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faqs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  pregunta VARCHAR(255) NOT NULL,
  respuesta TEXT NOT NULL,
  grupo VARCHAR(80) NOT NULL DEFAULT '',
  publicado TINYINT(1) NOT NULL DEFAULT 1,
  orden INT NOT NULL DEFAULT 0,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS equipo (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  rol VARCHAR(150) NOT NULL DEFAULT '',
  tipo VARCHAR(40) NOT NULL DEFAULT 'Equipo MAP',
  semblanza TEXT NULL,
  foto VARCHAR(255) NOT NULL DEFAULT '',
  linkedin VARCHAR(255) NOT NULL DEFAULT '',
  publicado TINYINT(1) NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS aliados (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  rol VARCHAR(150) NOT NULL DEFAULT '',
  logo VARCHAR(255) NOT NULL DEFAULT '',
  url VARCHAR(255) NOT NULL DEFAULT '',
  publicado TINYINT(1) NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS galeria (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  imagen VARCHAR(255) NOT NULL DEFAULT '',
  titulo VARCHAR(200) NOT NULL DEFAULT '',
  empresa VARCHAR(150) NOT NULL DEFAULT '',
  empresa_id INT UNSIGNED NULL,
  sticker TINYINT(1) NOT NULL DEFAULT 1,
  publicado TINYINT(1) NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0,
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_galeria_pub (publicado, orden)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Datos iniciales ----------

INSERT IGNORE INTO ajustes (clave, valor) VALUES
 ('sitio_nombre', 'MAP · Mexico Accelerator Programme'),
 ('conv_modo', 'manual'),
 ('conv_estado', 'proxima'),
 ('conv_apertura', ''),
 ('conv_cierre', ''),
 ('conv_dias_ultimos', '7'),
 ('conv_tras_cierre', 'cerrada'),
 ('conv_generacion_nueva', '7'),
 ('conv_fechas_texto', ''),
 ('conv_url_postulacion', 'https://aceleracionmap.com'),
 ('email_notificaciones', ''),
 ('email_remitente', ''),
 ('ga4_id', ''),
 ('gsc_verificacion', ''),
 ('red_instagram', ''),
 ('red_linkedin', ''),
 ('red_facebook', ''),
 ('red_youtube', ''),
 ('red_spotify', '');

-- FAQ del documento maestro V04 (borradores de web; no sustituyen las bases)
INSERT INTO faqs (pregunta, respuesta, grupo, publicado, orden) VALUES
 ('¿Qué es el MAP?', 'Es una plataforma de aceleración gratuita y acompañamiento personalizado para empresas sociales en crecimiento en México. Es una iniciativa de New Ventures en alianza con IKEA Social Entrepreneurship, con el apoyo de IKEA México.', '¿Tu empresa tiene el perfil?', 1, 1),
 ('¿Cuánto cuesta participar?', 'La aceleración es gratuita para las empresas seleccionadas.', '¿Tu empresa tiene el perfil?', 1, 2),
 ('¿Mi empresa puede postularse?', 'Pueden postularse empresas sociales y cooperativas legalmente constituidas, en crecimiento, que integren impacto social o socioambiental a su negocio y generen valor para comunidades en situación de vulnerabilidad. Las bases de referencia contemplan al menos dos años de operación en México y ventas anuales comprobables mínimas de $1 millón MXN.', '¿Tu empresa tiene el perfil?', 1, 3),
 ('¿Tengo que llamarme empresa social para postularme?', 'No. Lo importante es que tu negocio genere ingresos con soluciones a retos sociales o socioambientales y contribuya a mejorar los medios de vida de comunidades en situación de vulnerabilidad. Revisa los requisitos de participación.', '¿Tu empresa tiene el perfil?', 1, 4),
 ('¿Puedo contribuir a más de un ámbito de impacto?', 'Sí. Tu empresa puede contribuir a empleo inclusivo, agricultura inclusiva y regenerativa o economía circular inclusiva de manera transversal.', '¿Tu empresa tiene el perfil?', 1, 5),
 ('¿Puedo participar si aún no tengo una Teoría de Cambio o métricas avanzadas?', 'Sí. El acompañamiento te ayuda a desarrollar o fortalecer tu modelo de impacto, Teoría de Cambio e indicadores.', '¿Tu empresa tiene el perfil?', 1, 6),
 ('¿Puedo postularme si aún no alcanzo el punto de equilibrio?', 'Sí, siempre que exista una perspectiva clara de sostenibilidad financiera y potencial de escala.', '¿Tu empresa tiene el perfil?', 1, 7),
 ('¿Hay un tamaño mínimo o máximo de equipo?', 'Se consideran empresas pequeñas y medianas con capacidad técnica, operativa y estratégica para aprovechar la aceleración.', '¿Tu empresa tiene el perfil?', 1, 8),
 ('¿Mi empresa puede estar registrada en otro país?', 'Según los criterios de referencia, sí, siempre que cuente con al menos dos años de operación en México y personas beneficiarias en territorio mexicano.', '¿Tu empresa tiene el perfil?', 1, 9),
 ('¿Quién me acompaña y qué recibiré?', 'Recibirás mentoría estratégica, liderazgo, medición de impacto, experimentación y Summits con el apoyo de Lead Mentors, Thought Partners y especialistas. Según tu diagnóstico, podrán activarse mentorías técnicas, coaching, Financial Readiness y conexiones. Desde tu selección formas parte de la Comunidad MAP.', 'Acompañamiento y postulación', 1, 10),
 ('¿Cuánto dura la aceleración y cómo se realiza?', 'La modalidad prevista es híbrida: aproximadamente 14 meses, alrededor de dos sesiones virtuales al mes y cuatro encuentros presenciales en México.', 'Acompañamiento y postulación', 1, 11),
 ('¿Cuánto tiempo debe dedicar mi equipo?', 'Al menos dos personas fundadoras o líderes por empresa participan activamente en las mentorías, sesiones y encuentros del recorrido descrito arriba.', 'Acompañamiento y postulación', 1, 12),
 ('¿Hay apoyo financiero?', 'La fase de experimentación contempla la posibilidad de acceder a capital semilla según términos del programa. Los acompañamientos financieros se activan según necesidades y disponibilidad. Las empresas egresadas elegibles pueden solicitar crédito vía MAP Fund, sujeto a evaluación y aprobación.', 'Acompañamiento y postulación', 1, 13),
 ('¿Cuántas empresas serán seleccionadas?', 'La convocatoria prevé seleccionar hasta 10 empresas sociales para la séptima generación.', 'Acompañamiento y postulación', 1, 14),
 ('¿Cómo se realiza la selección?', 'Primero completas un formulario. Si avanzas, compartes más información; las empresas preseleccionadas pasan a entrevista. El Comité de Selección evalúa las postulaciones y recibirás una respuesta.', 'Acompañamiento y postulación', 1, 15),
 ('¿Qué pasa si mi empresa no es seleccionada?', 'Recibirás una respuesta sobre tu postulación. Podrás explorar futuras convocatorias del MAP u otros programas de New Ventures.', 'Acompañamiento y postulación', 1, 16),
 ('¿Qué sucede después de la aceleración?', 'Al concluir la aceleración, podrás acceder a mentorías especializadas, aprendizaje entre pares e Investment Readiness según tus necesidades y criterios de acceso. También podrás integrarte a Red Colectiva, la red de New Ventures. Sigues siendo parte de la Comunidad MAP. Una vez MAP, siempre MAP.', 'Acompañamiento y postulación', 1, 17),
 ('¿Cómo inicio mi postulación?', 'Consulta las bases y completa el formulario oficial en aceleracionmap.com. Ten a la mano información financiera, datos de impacto y tu visión de crecimiento.', 'Acompañamiento y postulación', 1, 18);

-- Galería: stickers enviados por New Ventures (oct 2026).
INSERT INTO galeria (imagen, titulo, empresa, publicado, orden) VALUES
 ('/assets/img/galeria/grupo-promesa-1.webp', 'Caja de cartón con envases y materiales reciclables', 'Grupo Promesa', 1, 1),
 ('/assets/img/galeria/grupo-promesa-2.webp', 'Ilustración de planeta, plantas, aerogenerador y contenedor de reciclaje', 'Grupo Promesa', 1, 2),
 ('/assets/img/galeria/la-cana-1.webp', 'Conejos tejidos a mano en colores pastel', 'La Caña', 1, 3),
 ('/assets/img/galeria/la-cana-2.webp', 'Rinoceronte morado tejido a mano', 'La Caña', 1, 4),
 ('/assets/img/galeria/la-cana-3.webp', 'Cebra tejida a mano', 'La Caña', 1, 5),
 ('/assets/img/galeria/la-cana-4.webp', 'Gato negro tejido con sombrero de bruja', 'La Caña', 1, 6),
 ('/assets/img/galeria/la-cana-5.webp', 'Muñeca bailarina tejida a mano', 'La Caña', 1, 7),
 ('/assets/img/galeria/la-cana-6.webp', 'Muñeca catrina tejida a mano con vestido morado', 'La Caña', 1, 8),
 ('/assets/img/galeria/gexus-1.webp', 'Vaca, ovejas, cerdo, cabra y gallinas en el campo', 'Gexus', 1, 9),
 ('/assets/img/galeria/gexus-2.webp', 'Vaca, gallo y cerdo con circuito digital', 'Gexus', 1, 10),
 ('/assets/img/galeria/gexus-3.webp', 'Planta con raíces iluminadas en el suelo', 'Gexus', 1, 11),
 ('/assets/img/galeria/gexus-4.webp', 'Hoja con microorganismos vista al microscopio', 'Gexus', 1, 12),
 ('/assets/img/galeria/cambiando-modelos-1.webp', 'Modelo con prótesis de pierna sentada en una silla', 'Cambiando Modelos', 1, 13),
 ('/assets/img/galeria/cambiando-modelos-2.webp', 'Modelo con lentes de sol y camisa azul', 'Cambiando Modelos', 1, 14),
 ('/assets/img/galeria/jangala-1.webp', 'Tres tabletas de chocolate Jangala', 'Jangala', 1, 15),
 ('/assets/img/galeria/jangala-2.webp', 'Tableta de chocolate sobre granos de cacao', 'Jangala', 1, 16),
 ('/assets/img/galeria/jangala-3.webp', 'Manos sosteniendo granos de cacao', 'Jangala', 1, 17),
 ('/assets/img/galeria/ecolana-1.webp', 'Caja de cartón sonriente', 'Ecolana', 1, 18),
 ('/assets/img/galeria/ecolana-2.webp', 'Bolsas de plástico sonrientes', 'Ecolana', 1, 19),
 ('/assets/img/galeria/ecolana-3.webp', 'Lata de aluminio sonriente', 'Ecolana', 1, 20),
 ('/assets/img/galeria/vero-amore-1.webp', 'Ciclo de sostenibilidad, sabor y salud alrededor del planeta', 'Vero Amore', 1, 21),
 ('/assets/img/galeria/vero-amore-2.webp', 'Caja de Açaí Express', 'Vero Amore', 1, 22),
 ('/assets/img/galeria/vero-amore-3.webp', 'Tres empaques de Awära', 'Vero Amore', 1, 23),
 ('/assets/img/galeria/rutopia-1.webp', 'Ruta de viaje con auto y punto de destino', 'Rutopía', 1, 24),
 ('/assets/img/galeria/semillero-tuux-1.webp', 'Ilustración de artesana tejiendo en telar de cintura', 'Semillero y Tuux', 1, 25),
 ('/assets/img/galeria/semillero-tuux-2.webp', 'Manos tejiendo una canasta de fibra natural', 'Semillero y Tuux', 1, 26),
 ('/assets/img/galeria/semillero-tuux-3.webp', 'Ilustración de artesana tejiendo en telar', 'Semillero y Tuux', 1, 27),
 ('/assets/img/galeria/tuux-1.webp', 'Artesana tejiendo en telar de cintura al aire libre', 'Tuux', 1, 28),
 ('/assets/img/galeria/tuux-2.webp', 'Artesana con piezas de palma tejida', 'Tuux', 1, 29);
