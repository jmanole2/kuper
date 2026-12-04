<?php
// What the admin panel can edit. Each section becomes one form in "Textos".
// Types: text, textarea, lines (one entry per line), image, checkbox, date, number, email.
declare(strict_types=1);

const CONTENT_SCHEMA = [
  'site' => ['label' => 'Sitio general', 'fields' => [
    'nombre'      => ['label' => 'Nombre del sitio', 'type' => 'text', 'default' => 'Kuper Media'],
    'titulo'      => ['label' => 'Título de la pestaña (Google)', 'type' => 'text', 'default' => 'Kuper Media | Agentes de IA a la medida para tu negocio'],
    'descripcion' => ['label' => 'Descripción para Google', 'type' => 'textarea', 'default' => 'Kuper Media crea agentes de IA a la medida que atienden a tus clientes en WhatsApp: responden, agendan y dan seguimiento con la información de tu negocio.'],
    'logo'        => ['label' => 'Logo (PNG con fondo transparente)', 'type' => 'image', 'default' => ''],
    'correo_aviso'=> ['label' => 'Correo que recibe avisos de registros y mensajes (opcional)', 'type' => 'email', 'default' => ''],
    'pie'         => ['label' => 'Texto del pie de página', 'type' => 'textarea', 'default' => "Agentes de IA a la medida.\nTu empresa, al siguiente nivel con IA."],
    'pie_derecha' => ['label' => 'Texto pequeño del pie (derecha)', 'type' => 'text', 'default' => 'Kuper y Agencia BE'],
  ]],
  'nav' => ['label' => 'Menú superior', 'fields' => [
    'boton1' => ['label' => 'Botón verde', 'type' => 'text', 'default' => 'Ver agentes'],
    'boton2' => ['label' => 'Botón blanco', 'type' => 'text', 'default' => 'Pedir demo'],
    'boton3' => ['label' => 'Botón gris', 'type' => 'text', 'default' => 'Contacto'],
  ]],
  'hero' => ['label' => 'Portada (barco animado)', 'fields' => [
    'linea1' => ['label' => 'Frase 1 (al empezar a bajar)', 'type' => 'textarea', 'default' => 'Reinventamos la forma en que tu negocio atiende a sus clientes.'],
    'linea2' => ['label' => 'Frase 2', 'type' => 'textarea', 'default' => 'Agentes de IA a la medida que convierten cada mensaje de WhatsApp...'],
    'linea3' => ['label' => 'Frase 3', 'type' => 'textarea', 'default' => 'en una conversación atendida al instante.'],
  ]],
  'socios' => ['label' => 'Socios (título)', 'fields' => [
    'titulo' => ['label' => 'Título de la sección', 'type' => 'textarea', 'default' => "Socios y aliados que\nconfían en nosotros"],
  ]],
  'planes' => ['label' => 'Tarjetas de servicios', 'fields' => [
    'titulo' => ['label' => 'Título', 'type' => 'textarea', 'default' => "Resuelve un problema hoy.\nCrece a tu ritmo."],
    'c1_etiqueta' => ['label' => 'Tarjeta 1 · etiqueta', 'type' => 'text', 'default' => '01 Inicio rápido'],
    'c1_titulo'   => ['label' => 'Tarjeta 1 · título', 'type' => 'text', 'default' => 'Un agente en tu WhatsApp'],
    'c1_texto'    => ['label' => 'Tarjeta 1 · texto', 'type' => 'textarea', 'default' => 'Preguntas, precios, horarios: empieza por lo que hoy te quita más tiempo. Tu agente responde con la información de tu negocio.'],
    'c1_boton'    => ['label' => 'Tarjeta 1 · botón', 'type' => 'text', 'default' => 'Empezar'],
    'c2_etiqueta' => ['label' => 'Tarjeta 2 · etiqueta', 'type' => 'text', 'default' => '02 A la medida'],
    'c2_titulo'   => ['label' => 'Tarjeta 2 · título', 'type' => 'text', 'default' => 'Un agente hecho para tu negocio'],
    'c2_texto'    => ['label' => 'Tarjeta 2 · texto', 'type' => 'textarea', 'default' => 'Nos cuentas de tu negocio, tus servicios y tus horarios, y creamos un agente que habla como tú y sigue tus reglas.'],
    'c2_boton'    => ['label' => 'Tarjeta 2 · botón', 'type' => 'text', 'default' => 'Cómo funciona'],
    'c3_etiqueta' => ['label' => 'Tarjeta 3 · etiqueta', 'type' => 'text', 'default' => '03 Operación completa'],
    'c3_titulo'   => ['label' => 'Tarjeta 3 · título', 'type' => 'text', 'default' => 'Varios agentes, un solo sistema'],
    'c3_texto'    => ['label' => 'Tarjeta 3 · texto', 'type' => 'textarea', 'default' => 'Atención, agenda, ventas y seguimiento conectados entre sí y con tus herramientas, con todo a la vista en un solo lugar.'],
    'c3_boton'    => ['label' => 'Tarjeta 3 · botón', 'type' => 'text', 'default' => 'Un sistema para todo'],
  ]],
  'calc' => ['label' => 'Calculadora', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Calculadora de atención'],
    'titulo'  => ['label' => 'Título', 'type' => 'text', 'default' => '¿Cuánto te cuesta responder a mano?'],
    'costo_mensual' => ['label' => 'Mantenimiento mensual (número)', 'type' => 'number', 'default' => '499'],
    'costo_inicial' => ['label' => 'Configuración inicial (número)', 'type' => 'number', 'default' => '5499'],
  ]],
  'porque' => ['label' => 'Pasos (contador 01–04)', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Por qué Kuper'],
    'titulo'  => ['label' => 'Título', 'type' => 'textarea', 'default' => "Así nace tu agente\nde IA a la medida"],
    'intro'   => ['label' => 'Introducción', 'type' => 'textarea', 'default' => 'Nos cuentas de tu negocio y creamos un agente que atiende con tu información, tu tono y tus reglas. Esto es lo que obtienes:'],
    'p1_titulo' => ['label' => 'Paso 1 · título', 'type' => 'text', 'default' => 'Atiende sin horario'],
    'p1_texto'  => ['label' => 'Paso 1 · texto', 'type' => 'textarea', 'default' => 'Tu agente responde al momento, de día, de noche y en fin de semana, con la información real de tu negocio.'],
    'p2_titulo' => ['label' => 'Paso 2 · título', 'type' => 'text', 'default' => 'Hecho a tu medida'],
    'p2_texto'  => ['label' => 'Paso 2 · texto', 'type' => 'textarea', 'default' => 'Empezamos por lo que más necesitas y lo ampliamos cuando tu operación crece. Servicios, precios y horarios: todo sale de lo que tú nos cuentas.'],
    'p3_titulo' => ['label' => 'Paso 3 · título', 'type' => 'text', 'default' => 'Libera a tu equipo'],
    'p3_texto'  => ['label' => 'Paso 3 · texto', 'type' => 'textarea', 'default' => 'Las preguntas que se repiten las resuelve el agente; tu gente se concentra en lo que sí necesita a una persona.'],
    'p4_titulo' => ['label' => 'Paso 4 · título', 'type' => 'text', 'default' => 'Precio claro'],
    'p4_texto'  => ['label' => 'Paso 4 · texto', 'type' => 'textarea', 'default' => 'Configuración inicial de $5,499 y mantenimiento y soporte de $499 al mes. Sin sorpresas.'],
  ]],
  'plataforma' => ['label' => 'Carrusel de soluciones (títulos)', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Plataforma'],
    'titulo'  => ['label' => 'Título', 'type' => 'text', 'default' => 'Un sistema modular. Posibilidades infinitas.'],
    'intro'   => ['label' => 'Introducción', 'type' => 'textarea', 'default' => 'Arma tu operación un agente a la vez. Empieza con el que más necesitas y suma los demás cuando estés listo: todos comparten la misma información de tu negocio.'],
  ]],
  'eventos' => ['label' => 'Eventos (títulos)', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Agenda'],
    'titulo'  => ['label' => 'Título', 'type' => 'text', 'default' => 'Próximos eventos'],
    'intro'   => ['label' => 'Introducción', 'type' => 'textarea', 'default' => 'Talleres, ferias y sesiones donde puedes conocernos en persona.'],
    'vacio'   => ['label' => 'Texto cuando no hay eventos próximos', 'type' => 'text', 'default' => 'Pronto anunciaremos nuevos eventos.'],
  ]],
  'promesa' => ['label' => 'Frase destacada', 'fields' => [
    'eyebrow' => ['label' => 'Texto pequeño', 'type' => 'text', 'default' => 'Hecho contigo'],
    'titulo'  => ['label' => 'Título', 'type' => 'textarea', 'default' => 'Creado junto a negocios que quieren un nuevo estándar de atención'],
    'chips'   => ['label' => 'Recuadros de la cuadrícula (uno por línea)', 'type' => 'lines', 'default' => "Tu negocio\nHorarios\nServicios\nPrecios\nTu tono"],
    'cita'    => ['label' => 'Cita', 'type' => 'textarea', 'default' => '“Nos cuentas de tu negocio… y creamos tu agente a la medida.”'],
    'autor'   => ['label' => 'Autor de la cita', 'type' => 'text', 'default' => 'Kuper Media'],
    'autor_sub' => ['label' => 'Cargo / subtítulo del autor', 'type' => 'text', 'default' => 'Agentes de IA a la medida'],
  ]],
  'contacto' => ['label' => 'Contacto', 'fields' => [
    'titulo'   => ['label' => 'Título', 'type' => 'text', 'default' => 'Escríbenos y te respondemos el mismo día, a tu manera'],
    'intro'    => ['label' => 'Texto', 'type' => 'textarea', 'default' => 'Llena el formulario y con gusto platicamos de cómo Kuper puede llevar tu empresa al siguiente nivel con IA:'],
    'puntos'   => ['label' => 'Lista con viñetas (uno por línea)', 'type' => 'lines', 'default' => "Demo de 30 minutos\nLlamada para conocer tu negocio\nEstimación de ahorro"],
    'cierre'   => ['label' => 'Frase final', 'type' => 'text', 'default' => 'Tu empresa, al siguiente nivel con IA.'],
    'opciones' => ['label' => 'Opciones de "¿Cómo te ayudamos?" (una por línea)', 'type' => 'lines', 'default' => "Agendar una demo de 30 minutos\nQuiero un agente en WhatsApp\nQuiero un agente a la medida\nRevisar mi estimación de ahorro\nOtra cosa"],
    'gracias'  => ['label' => 'Mensaje al enviar', 'type' => 'text', 'default' => '¡Listo! Te respondemos el mismo día.'],
  ]],
  'faq' => ['label' => 'Preguntas frecuentes (títulos)', 'fields' => [
    'titulo' => ['label' => 'Título', 'type' => 'text', 'default' => 'Preguntas frecuentes'],
    'intro'  => ['label' => 'Introducción', 'type' => 'text', 'default' => 'Las dudas más comunes antes de empezar con Kuper.'],
  ]],
  'promo' => ['label' => 'Promoción (registro con descuento)', 'fields' => [
    'activo'       => ['label' => 'Mostrar la promoción en el sitio', 'type' => 'checkbox', 'default' => '1'],
    'fecha_limite' => ['label' => 'Se oculta sola después de esta fecha (vacío = sin fecha)', 'type' => 'date', 'default' => ''],
    'banner'       => ['label' => 'Texto de la franja superior', 'type' => 'text', 'default' => 'Promoción: regístrate y obtén descuento en tu proyecto de exportación'],
    'etiqueta'     => ['label' => 'Etiqueta de la ventana', 'type' => 'text', 'default' => 'Promoción por tiempo limitado'],
    'titulo'       => ['label' => 'Título de la ventana', 'type' => 'text', 'default' => 'Proyecto de exportación con descuento'],
    'descuento'    => ['label' => 'Descuento (texto grande, p. ej. 20%)', 'type' => 'text', 'default' => '20%'],
    'texto'        => ['label' => 'Texto de la ventana', 'type' => 'textarea', 'default' => 'Regístrate para ser elegible al descuento en tu proyecto de exportación. Revisamos tu caso y te contactamos para confirmar las condiciones.'],
    'boton'        => ['label' => 'Texto del botón', 'type' => 'text', 'default' => 'Quiero registrarme'],
    'gracias'      => ['label' => 'Mensaje al registrarse', 'type' => 'textarea', 'default' => '¡Gracias por registrarte! Te contactaremos para confirmar si tu proyecto es elegible.'],
    'segundos'     => ['label' => 'Abrir la ventana sola después de N segundos (0 = solo con la franja)', 'type' => 'number', 'default' => '12'],
    'condiciones'  => ['label' => 'Condiciones (texto pequeño)', 'type' => 'textarea', 'default' => 'Sujeto a revisión del proyecto. El registro no garantiza el descuento.'],
  ]],
  'aviso' => ['label' => 'Aviso de privacidad', 'fields' => [
    'texto' => ['label' => 'Texto completo del aviso de privacidad', 'type' => 'textarea', 'default' => "Este es un texto de ejemplo. Sustitúyelo por tu aviso de privacidad.\n\nResponsable: [nombre de tu empresa y domicilio].\n\nDatos que recabamos: nombre, empresa, correo, teléfono y la información de tu proyecto que nos compartes en los formularios.\n\nFinalidad: contactarte sobre tu solicitud o registro a la promoción.\n\nDerechos ARCO: para acceder, rectificar, cancelar u oponerte al uso de tus datos, escribe a [correo]."],
  ]],
];

// List types editable as rows ("Eventos", "Socios", ...). Only the listed columns show in the form.
const LIST_SCHEMA = [
  'eventos' => ['label' => 'Eventos', 'singular' => 'evento', 'sorted_by_date' => true, 'fields' => [
    'title' => ['label' => 'Nombre del evento', 'type' => 'text', 'required' => true],
    'date'  => ['label' => 'Fecha', 'type' => 'date', 'required' => true],
    'place' => ['label' => 'Lugar (ciudad, sede u "En línea")', 'type' => 'text'],
    'body'  => ['label' => 'Descripción', 'type' => 'textarea'],
    'url'   => ['label' => 'Enlace para registrarse (opcional)', 'type' => 'url'],
    'image' => ['label' => 'Imagen (opcional)', 'type' => 'image'],
  ]],
  'socios' => ['label' => 'Socios', 'singular' => 'socio', 'fields' => [
    'title' => ['label' => 'Nombre', 'type' => 'text', 'required' => true],
    'image' => ['label' => 'Logo (opcional; si no hay, se muestra el nombre)', 'type' => 'image'],
    'url'   => ['label' => 'Sitio web (opcional)', 'type' => 'url'],
  ]],
  'soluciones' => ['label' => 'Soluciones (carrusel)', 'singular' => 'solución', 'fields' => [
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

function seed_items(): array
{
    $in = fn(int $days) => date('Y-m-d', strtotime("+$days days"));
    return [
      ['type' => 'eventos', 'title' => 'Ejemplo: Taller de exportación para PyMEs', 'date' => $in(30), 'place' => 'En línea', 'body' => 'Evento de ejemplo. Edítalo o bórralo desde el panel de administración.'],
      ['type' => 'eventos', 'title' => 'Ejemplo: Feria de comercio exterior', 'date' => $in(60), 'place' => 'Ciudad de México', 'body' => 'Evento de ejemplo. Edítalo o bórralo desde el panel de administración.'],
      ['type' => 'socios', 'title' => 'Agencia BE'],
      ['type' => 'socios', 'title' => 'Socio de ejemplo 1'],
      ['type' => 'socios', 'title' => 'Socio de ejemplo 2'],
      ['type' => 'socios', 'title' => 'Socio de ejemplo 3'],
      ['type' => 'socios', 'title' => 'Socio de ejemplo 4'],
      ['type' => 'socios', 'title' => 'Socio de ejemplo 5'],
      ['type' => 'soluciones', 'subtitle' => 'Atención', 'title' => 'Responde al instante, todo el día', 'body' => 'El agente contesta dudas, precios, horarios y ubicación con la información de tu negocio, en el tono de tu marca. Cuando algo necesita a una persona, te pasa la conversación con el contexto completo.'],
      ['type' => 'soluciones', 'subtitle' => 'Agenda', 'title' => 'Citas y reservas sin ir y venir', 'body' => 'Propone horarios disponibles, confirma la cita y la registra en tu calendario. Tus clientes agendan desde el mismo chat.'],
      ['type' => 'soluciones', 'subtitle' => 'Ventas', 'title' => 'De la pregunta al pedido', 'body' => 'Presenta tu catálogo, arma cotizaciones y guía al cliente hasta cerrar el pedido, siguiendo las reglas que tú defines.'],
      ['type' => 'soluciones', 'subtitle' => 'Seguimiento', 'title' => 'Ninguna conversación se queda a medias', 'body' => 'Recordatorios, confirmaciones y mensajes de seguimiento que salen solos, y un registro ordenado de cada cliente.'],
      ['type' => 'faq', 'subtitle' => 'El agente', 'title' => '¿Qué hace exactamente un agente de Kuper?', 'body' => 'Atiende a tus clientes por chat: responde preguntas, comparte precios y horarios, y da seguimiento, usando la información que tú nos das de tu negocio.'],
      ['type' => 'faq', 'subtitle' => 'El agente', 'title' => '¿En qué canales funciona?', 'body' => 'El punto de partida es WhatsApp. Si necesitas otros canales o conexiones con tus herramientas, lo revisamos contigo al diseñar tu agente a la medida.'],
      ['type' => 'faq', 'subtitle' => 'Precio', 'title' => '¿Cuánto cuesta?', 'body' => 'La configuración inicial es de $5,499 y el mantenimiento y soporte es de $499 al mes.'],
      ['type' => 'faq', 'subtitle' => 'Puesta en marcha', 'title' => '¿Qué necesito para empezar?', 'body' => 'Cuatro cosas: tus cuentas, la infraestructura, la información de tu negocio y el pago. Te acompañamos en cada paso.'],
      ['type' => 'faq', 'subtitle' => 'Operación', 'title' => '¿Puedo cambiar lo que responde el agente?', 'body' => 'Sí. Cuando cambian tus precios, horarios o servicios, actualizamos la información del agente.'],
    ];
}
