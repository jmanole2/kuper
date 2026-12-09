<?php
// What the admin panel can edit. Each section becomes one form in "Textos".
// Types: text, textarea, lines (one entry per line), image, checkbox, date, number, email, url.
declare(strict_types=1);

const CONTENT_SCHEMA = [
  'site' => ['label' => 'Sitio general', 'fields' => [
    'nombre'      => ['label' => 'Nombre que se muestra junto al logo', 'type' => 'text', 'default' => 'Tradius Hispana'],
    'titulo'      => ['label' => 'Título de la pestaña (Google)', 'type' => 'text', 'default' => 'Tradius Hispana | Consultoría de importación y exportación México – España'],
    'descripcion' => ['label' => 'Descripción para Google', 'type' => 'textarea', 'default' => 'Proyectos entre México y España, respaldados por socios estratégicos en ambos continentes. Logística y aduanas. Consultoría de importación y exportación.'],
    'logo'        => ['label' => 'Logo (PNG con fondo transparente). Vacío = logo actual de Tradius', 'type' => 'image', 'default' => ''],
    'correo_aviso'=> ['label' => 'Correo que recibe avisos de registros y mensajes (opcional)', 'type' => 'email', 'default' => ''],
    'pie'         => ['label' => 'Texto del pie de página', 'type' => 'textarea', 'default' => 'Consultoría de importación y exportación entre México y España.'],
    'pie_derecha' => ['label' => 'Texto pequeño del pie (derecha)', 'type' => 'text', 'default' => 'Tradius Hispana, S.L.'],
    'linkedin'    => ['label' => 'Enlace a LinkedIn (vacío = no se muestra)', 'type' => 'url', 'default' => 'https://www.linkedin.com/company/tradius-consultores/about/'],
  ]],
  'nav' => ['label' => 'Menú superior', 'fields' => [
    'boton1' => ['label' => 'Botón amarillo (lleva a Contacto)', 'type' => 'text', 'default' => 'Contáctanos'],
    'boton2' => ['label' => 'Botón blanco (abre la promoción si está activa)', 'type' => 'text', 'default' => 'Promoción'],
    'boton3' => ['label' => 'Botón gris (lleva a Eventos)', 'type' => 'text', 'default' => 'Eventos'],
  ]],
  'hero' => ['label' => 'Portada (video)', 'fields' => [
    'video'  => ['label' => 'Video de fondo (MP4, sin sonido, máx. 40 MB). Vacío = video incluido', 'type' => 'video', 'default' => ''],
    'poster' => ['label' => 'Imagen mientras carga el video (opcional)', 'type' => 'image', 'default' => ''],
    'linea1' => ['label' => 'Frase 1 (al empezar a bajar)', 'type' => 'textarea', 'default' => 'Impulsamos tu negocio hacia mercados globales.'],
    'linea2' => ['label' => 'Frase 2', 'type' => 'textarea', 'default' => 'Proyectos entre México y España, con socios en ambos continentes...'],
    'linea3' => ['label' => 'Frase 3', 'type' => 'textarea', 'default' => 'con España como tu puerta de entrada a Europa.'],
  ]],
  'socios' => ['label' => 'Socios (título)', 'fields' => [
    'titulo' => ['label' => 'Título de la sección', 'type' => 'textarea', 'default' => "Nuestros socios\nen ambos continentes"],
  ]],
  'planes' => ['label' => 'Acerca de (3 tarjetas)', 'fields' => [
    'titulo' => ['label' => 'Título', 'type' => 'textarea', 'default' => "Acerca de\nTradius Hispana"],
    'c1_etiqueta' => ['label' => 'Tarjeta 1 · etiqueta', 'type' => 'text', 'default' => '01 Misión'],
    'c1_titulo'   => ['label' => 'Tarjeta 1 · título', 'type' => 'text', 'default' => 'Nuestra misión'],
    'c1_texto'    => ['label' => 'Tarjeta 1 · texto', 'type' => 'textarea', 'default' => 'Facilitar el comercio internacional y ayudar a las empresas a expandir sus fronteras, con asesoría experta y soluciones personalizadas para su logística de exportación e importación.'],
    'c1_boton'    => ['label' => 'Tarjeta 1 · botón', 'type' => 'text', 'default' => 'Contáctanos'],
    'c2_etiqueta' => ['label' => 'Tarjeta 2 · etiqueta', 'type' => 'text', 'default' => '02 Servicios'],
    'c2_titulo'   => ['label' => 'Tarjeta 2 · título', 'type' => 'text', 'default' => 'Nuestros servicios'],
    'c2_texto'    => ['label' => 'Tarjeta 2 · texto', 'type' => 'textarea', 'default' => 'Análisis de mercado, asesoría en regulación aduanera y estrategias de importación y exportación, con especial énfasis en el mercado español.'],
    'c2_boton'    => ['label' => 'Tarjeta 2 · botón', 'type' => 'text', 'default' => 'Ver servicios'],
    'c3_etiqueta' => ['label' => 'Tarjeta 3 · etiqueta', 'type' => 'text', 'default' => '03 Por qué elegirnos'],
    'c3_titulo'   => ['label' => 'Tarjeta 3 · título', 'type' => 'text', 'default' => 'Expertos del sector'],
    'c3_texto'    => ['label' => 'Tarjeta 3 · texto', 'type' => 'textarea', 'default' => 'Nos enfocamos en los resultados y en la satisfacción del cliente, y construimos relaciones sólidas y duraderas con cada uno de nuestros clientes.'],
    'c3_boton'    => ['label' => 'Tarjeta 3 · botón', 'type' => 'text', 'default' => 'Hablar con un experto'],
  ]],
  'calc' => ['label' => 'Calculadora de importación', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Calculadora de importación'],
    'titulo'  => ['label' => 'Título', 'type' => 'text', 'default' => '¿Cuánto cuesta poner tu mercancía en España?'],
    'nota'    => ['label' => 'Nota bajo el resultado', 'type' => 'textarea', 'default' => 'Estimación orientativa: el arancel y el IVA se calculan sobre el valor en aduana (mercancía + flete + seguro). No incluye impuestos especiales ni otros cargos. Consulta el arancel exacto de tu producto antes de decidir; nosotros te ayudamos a confirmarlo.'],
  ]],
  'porque' => ['label' => 'Cómo trabajamos (4 pasos con video)', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Cómo trabajamos'],
    'titulo'  => ['label' => 'Título', 'type' => 'textarea', 'default' => "De la idea al contenedor,\npaso a paso"],
    'intro'   => ['label' => 'Introducción', 'type' => 'textarea', 'default' => 'Te acompañamos en cada etapa del proceso comercial internacional, aprovechando nuestra presencia formal en México y España.'],
    'p1_titulo' => ['label' => 'Paso 1 · título', 'type' => 'text', 'default' => 'Diagnóstico'],
    'p1_texto'  => ['label' => 'Paso 1 · texto', 'type' => 'textarea', 'default' => 'Entendemos tu producto, tus objetivos y tu capacidad para exportar o importar antes de proponer nada.'],
    'p2_titulo' => ['label' => 'Paso 2 · título', 'type' => 'text', 'default' => 'Análisis de mercado'],
    'p2_texto'  => ['label' => 'Paso 2 · texto', 'type' => 'textarea', 'default' => 'Identificamos oportunidades y riesgos en el mercado de destino con información actualizada.'],
    'p3_titulo' => ['label' => 'Paso 3 · título', 'type' => 'text', 'default' => 'Plan y cumplimiento'],
    'p3_texto'  => ['label' => 'Paso 3 · texto', 'type' => 'textarea', 'default' => 'Diseñamos tu estrategia y revisamos normativa aduanera, requisitos legales y documentación.'],
    'p4_titulo' => ['label' => 'Paso 4 · título', 'type' => 'text', 'default' => 'Operación y logística'],
    'p4_texto'  => ['label' => 'Paso 4 · texto', 'type' => 'textarea', 'default' => 'Coordinamos la operación con nuestros socios para que tu mercancía llegue en orden y tú te concentres en crecer.'],
  ]],
  'plataforma' => ['label' => 'Servicios (títulos del carrusel)', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Servicios'],
    'titulo'  => ['label' => 'Título', 'type' => 'text', 'default' => 'Algunos de nuestros servicios'],
    'intro'   => ['label' => 'Introducción', 'type' => 'textarea', 'default' => 'Nuestro equipo de expertos está listo para guiarte en cada paso del proceso comercial internacional, con especial énfasis en el mercado español.'],
  ]],
  'eventos' => ['label' => 'Eventos (títulos)', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Agenda'],
    'titulo'  => ['label' => 'Título', 'type' => 'text', 'default' => 'Próximos eventos'],
    'intro'   => ['label' => 'Introducción', 'type' => 'textarea', 'default' => 'Acompáñanos en nuestros próximos eventos, desde reuniones comunitarias, degustaciones y ventas especiales hasta eventos internacionales. ¡Súmate a nuestra agenda!'],
    'vacio'   => ['label' => 'Texto cuando no hay eventos próximos', 'type' => 'text', 'default' => 'Pronto anunciaremos nuevos eventos.'],
  ]],
  'promesa' => ['label' => 'Frase destacada', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Por qué elegirnos'],
    'titulo'  => ['label' => 'Título', 'type' => 'textarea', 'default' => 'Presencia formal en México y España para llevar tu producto a Europa'],
    'chips'   => ['label' => 'Recuadros de la cuadrícula (uno por línea)', 'type' => 'lines', 'default' => "México\nEspaña\nAduanas\nLogística\nEuropa"],
    'cita'    => ['label' => 'Cita', 'type' => 'textarea', 'default' => '“Nos comprometemos a ofrecer un servicio excepcional y a construir relaciones sólidas y duraderas con cada uno de nuestros clientes.”'],
    'autor'   => ['label' => 'Autor de la cita', 'type' => 'text', 'default' => 'Tradius Hispana'],
    'autor_sub' => ['label' => 'Cargo / subtítulo del autor', 'type' => 'text', 'default' => 'Consultoría de importación y exportación'],
  ]],
  'contacto' => ['label' => 'Contacto', 'fields' => [
    'titulo'   => ['label' => 'Título', 'type' => 'text', 'default' => 'Comunícate con nosotros: tenemos la estrategia acorde a tus necesidades'],
    'intro'    => ['label' => 'Texto', 'type' => 'textarea', 'default' => 'Llena el formulario y te contactamos para conocer tu proyecto:'],
    'puntos'   => ['label' => 'Lista con viñetas (uno por línea)', 'type' => 'lines', 'default' => "Consultoría de importación y exportación\nAnálisis de mercados internacionales\nLogística y aduanas"],
    'empresa'  => ['label' => 'Razón social', 'type' => 'text', 'default' => 'Tradius Hispana, S.L.'],
    'direccion'=> ['label' => 'Dirección', 'type' => 'textarea', 'default' => 'C. de Juan Ramón Jiménez, 8, piso 1 pta 15a, Chamartín, 28036 Madrid, España'],
    'correo'   => ['label' => 'Correo de contacto', 'type' => 'email', 'default' => 'marco@tradius.es'],
    'telefono' => ['label' => 'Teléfono', 'type' => 'text', 'default' => '+34 664 318 369'],
    'opciones' => ['label' => 'Opciones de "¿Cómo te ayudamos?" (una por línea)', 'type' => 'lines', 'default' => "Quiero exportar a España / Europa\nQuiero importar desde México\nAnálisis de mercado\nTrámites aduaneros y logística\nOtra cosa"],
    'gracias'  => ['label' => 'Mensaje al enviar', 'type' => 'text', 'default' => '¡Gracias! Te contactaremos muy pronto.'],
  ]],
  'faq' => ['label' => 'Preguntas frecuentes (títulos)', 'fields' => [
    'titulo' => ['label' => 'Título', 'type' => 'text', 'default' => 'Preguntas frecuentes'],
    'intro'  => ['label' => 'Introducción', 'type' => 'text', 'default' => 'Las dudas más comunes antes de empezar tu proyecto internacional.'],
  ]],
  'boletin' => ['label' => 'Suscripción al boletín', 'fields' => [
    'activo'  => ['label' => 'Mostrar el formulario de suscripción', 'type' => 'checkbox', 'default' => '1'],
    'titulo'  => ['label' => 'Título', 'type' => 'text', 'default' => 'Suscríbete'],
    'texto'   => ['label' => 'Texto', 'type' => 'text', 'default' => 'Recibe novedades de eventos, ferias y oportunidades entre México y España.'],
    'gracias' => ['label' => 'Mensaje al suscribirse', 'type' => 'text', 'default' => '¡Listo! Te has suscrito.'],
  ]],
  'promo' => ['label' => 'Promoción (registro con descuento)', 'fields' => [
    'activo'       => ['label' => 'Mostrar la promoción en el sitio', 'type' => 'checkbox', 'default' => '1'],
    'fecha_limite' => ['label' => 'Se oculta sola después de esta fecha (vacío = sin fecha)', 'type' => 'date', 'default' => ''],
    'banner'       => ['label' => 'Texto de la franja superior', 'type' => 'text', 'default' => 'Promoción: regístrate y tu proyecto de exportación puede obtener descuento'],
    'etiqueta'     => ['label' => 'Etiqueta de la ventana', 'type' => 'text', 'default' => 'Promoción por tiempo limitado'],
    'titulo'       => ['label' => 'Título de la ventana', 'type' => 'text', 'default' => 'Proyecto de exportación con descuento'],
    'descuento'    => ['label' => 'Descuento en grande, p. ej. 20% (vacío = no se muestra)', 'type' => 'text', 'default' => ''],
    'texto'        => ['label' => 'Texto de la ventana', 'type' => 'textarea', 'default' => 'Regístrate para ser elegible al descuento en tu proyecto de exportación. Revisamos tu caso y te contactamos para confirmar las condiciones.'],
    'boton'        => ['label' => 'Texto del botón', 'type' => 'text', 'default' => 'Quiero registrarme'],
    'gracias'      => ['label' => 'Mensaje al registrarse', 'type' => 'textarea', 'default' => '¡Gracias por registrarte! Te contactaremos para confirmar si tu proyecto es elegible.'],
    'segundos'     => ['label' => 'Abrir la ventana sola N segundos después de entrar (0 = solo con la franja)', 'type' => 'number', 'default' => '2'],
    'condiciones'  => ['label' => 'Condiciones (texto pequeño)', 'type' => 'textarea', 'default' => 'Sujeto a revisión del proyecto. El registro no garantiza el descuento.'],
  ]],
  'aviso' => ['label' => 'Política de privacidad', 'fields' => [
    'texto' => ['label' => 'Texto completo de la política de privacidad', 'type' => 'textarea', 'default' => "Protección de datos: en cumplimiento de la normativa de protección de datos personales, le informamos que sus datos son tratados por Tradius Hispana, S.L. con la finalidad de gestionar las relaciones comerciales y comunicaciones entre ambas partes, realizar cotizaciones, presupuestos y su seguimiento. También serán usados para gestionar los servicios relacionados solicitados. En servicios internacionales, sus datos podrán comunicarse a autoridades en terceros países para ejecutar lo que se establezca en el contrato que se pacte entre ambas partes.\n\nLos datos que nos envía por los formularios de este sitio (contacto, registro a la promoción y suscripción al boletín) se usan solo para responder a su solicitud y, si se suscribe, para enviarle novedades. Puede darse de baja en cualquier momento.\n\nTiene derecho a acceder, rectificar y suprimir los datos, así como otros derechos, solicitándolo a través del email: contacto@tradius.es\n\nEste sitio no usa cookies de análisis ni de publicidad: solo una cookie técnica necesaria para que funcionen los formularios."],
  ]],
];

// List types editable as rows ("Eventos", "Socios", ...). Only the listed columns show in the form.
const LIST_SCHEMA = [
  'eventos' => ['label' => 'Eventos', 'singular' => 'evento', 'fields' => [
    'title'    => ['label' => 'Nombre del evento', 'type' => 'text', 'required' => true],
    'date'     => ['label' => 'Fecha (sirve para ordenar y para ocultarlo cuando pase)', 'type' => 'date', 'required' => true],
    'subtitle' => ['label' => 'Fecha como texto (opcional; p. ej. "6 – 8 oct." o "Diciembre 2026")', 'type' => 'text'],
    'place'    => ['label' => 'Lugar (ciudad, sede u "En línea")', 'type' => 'text'],
    'body'     => ['label' => 'Descripción', 'type' => 'textarea'],
    'url'      => ['label' => 'Enlace para registrarse o más información (opcional)', 'type' => 'url'],
    'image'    => ['label' => 'Imagen (opcional)', 'type' => 'image'],
  ]],
  'socios' => ['label' => 'Socios', 'singular' => 'socio', 'fields' => [
    'title' => ['label' => 'Nombre', 'type' => 'text', 'required' => true],
    'image' => ['label' => 'Logo (opcional; si no hay, se muestra el nombre)', 'type' => 'image'],
    'url'   => ['label' => 'Sitio web (opcional)', 'type' => 'url'],
  ]],
  'soluciones' => ['label' => 'Servicios (carrusel)', 'singular' => 'servicio', 'fields' => [
    'subtitle' => ['label' => 'Pestaña (palabra corta)', 'type' => 'text', 'required' => true],
    'title'    => ['label' => 'Título', 'type' => 'text', 'required' => true],
    'body'     => ['label' => 'Texto', 'type' => 'textarea'],
  ]],
  'faq' => ['label' => 'Preguntas frecuentes', 'singular' => 'pregunta', 'fields' => [
    'subtitle' => ['label' => 'Categoría (las preguntas con la misma categoría se agrupan)', 'type' => 'text', 'required' => true],
    'title'    => ['label' => 'Pregunta', 'type' => 'text', 'required' => true],
    'body'     => ['label' => 'Respuesta', 'type' => 'textarea', 'required' => true],
  ]],
];

// Content the site starts with (taken from the current tradius.es). Images under img/ ship with the site.
function seed_items(): array
{
    return [
      ['type' => 'eventos', 'title' => 'Fruit Attraction Madrid 2026', 'date' => '2026-10-08', 'subtitle' => '6 – 8 oct.', 'place' => 'Madrid', 'image' => 'img/eventos/fruit-attraction-2026.jpg', 'body' => 'Feria internacional del sector hortofrutícola.'],
      ['type' => 'eventos', 'title' => 'Próximo evento: por anunciar', 'date' => '2026-12-31', 'subtitle' => 'Diciembre 2026', 'place' => 'Por anunciar'],
      ['type' => 'eventos', 'title' => 'Próximo evento: por anunciar', 'date' => '2027-01-31', 'subtitle' => 'Enero 2027', 'place' => 'Por anunciar'],
      ['type' => 'socios', 'title' => 'Concierge Empresarial MF', 'image' => 'img/socios/concierge-mf.jpg'],
      ['type' => 'socios', 'title' => 'Casintra Grupo', 'image' => 'img/socios/casintra.jpg'],
      ['type' => 'socios', 'title' => 'Grupo SIG Agencias Aduanales', 'image' => 'img/socios/grupo-sig.jpg'],
      ['type' => 'socios', 'title' => 'Club Cámara Oviedo', 'image' => 'img/socios/club-camara-oviedo.jpg'],
      ['type' => 'soluciones', 'subtitle' => 'Asesoría', 'title' => 'Asesoría personalizada', 'body' => 'Te ayudamos a navegar el complejo mundo del comercio internacional. Nos enfocamos en comprender tus necesidades específicas y en darte soluciones efectivas que impulsen tu crecimiento en mercados globales.'],
      ['type' => 'soluciones', 'subtitle' => 'Mercados', 'title' => 'Análisis de mercados internacionales', 'body' => 'Analizamos a fondo los mercados de tu interés para identificar oportunidades y riesgos, con estrategias e información actualizada para que tomes decisiones informadas, aprovechando nuestra presencia formal en México y España.'],
      ['type' => 'soluciones', 'subtitle' => 'Operaciones', 'title' => 'Gestión de operaciones comerciales', 'body' => 'Optimizamos tus procesos de importación y exportación: logística, cumplimiento y documentación en orden, para que tú te concentres en hacer crecer tu negocio.'],
      ['type' => 'soluciones', 'subtitle' => 'Normativa', 'title' => 'Asistencia en cumplimiento normativo', 'body' => 'Te orientamos sobre normativa aduanera, leyes de importación y exportación y otros requisitos legales locales e internacionales, para que tu negocio opere sin inconvenientes.'],
      ['type' => 'soluciones', 'subtitle' => 'Estrategia', 'title' => 'Consultoría en estrategias de exportación', 'body' => 'Diseñamos contigo un plan de exportación alineado con tus objetivos comerciales: identificamos mercados objetivo y optimizamos tu propuesta de valor.'],
      ['type' => 'faq', 'subtitle' => 'Servicios', 'title' => '¿Qué hace Tradius Hispana?', 'body' => 'Somos una consultoría de importación y exportación: asesoría personalizada, análisis de mercados, gestión de operaciones comerciales, cumplimiento normativo y estrategias de exportación.'],
      ['type' => 'faq', 'subtitle' => 'Servicios', 'title' => '¿Entre qué países trabajan?', 'body' => 'Trabajamos proyectos entre México y España, con presencia formal en ambos países y socios estratégicos en los dos continentes. España es tu puerta de entrada a Europa.'],
      ['type' => 'faq', 'subtitle' => 'Servicios', 'title' => '¿Me ayudan con aduanas y logística?', 'body' => 'Sí. Te orientamos sobre normativa aduanera y documentación, y coordinamos la operación con nuestros socios estratégicos.'],
      ['type' => 'faq', 'subtitle' => 'Proceso', 'title' => '¿Cómo empiezo?', 'body' => 'Escríbenos con el formulario de contacto o al correo marco@tradius.es. Revisamos tu caso y te proponemos la estrategia acorde a tus necesidades.'],
      ['type' => 'faq', 'subtitle' => 'Proceso', 'title' => '¿La calculadora da el costo exacto?', 'body' => 'No: es una estimación orientativa. El arancel depende de la clasificación de tu producto y del origen de la mercancía; te ayudamos a confirmarlo.'],
      ['type' => 'faq', 'subtitle' => 'Promoción', 'title' => '¿Cómo funciona la promoción para proyectos de exportación?', 'body' => 'Te registras con los datos de tu proyecto, lo revisamos y te contactamos para confirmar si es elegible y las condiciones del descuento.'],
    ];
}
