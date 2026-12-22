<?php
/**
 * MAP · Registro de contenidos editables por página.
 *
 * Cada campo: 'clave' => [Etiqueta en el admin, tipo, valor por defecto, opciones]
 * Tipos: text · textarea · image · file · url · items (lista repetible con 'sub')
 * El valor por defecto es el texto del documento maestro V04 (14 dic 2026).
 * Lo que se guarde en el admin (tabla contenidos) reemplaza al valor por defecto.
 * En los textos, [[palabra]] se pinta con el color de resaltado del diseño.
 */

$CONTENIDOS = [

/* ============================================================ GLOBAL */
'global' => ['titulo' => 'Global (menú, footer, formularios)', 'ruta' => null, 'secciones' => [
    'Marca' => [
        'logo'          => ['Logo MAP (SVG o PNG)', 'image', ''],
        'logo_blanco'   => ['Logo MAP en blanco (footer)', 'image', ''],
        'claim'         => ['Claim', 'text', 'Detonando el potencial de impacto.'],
        'firma'         => ['Firma institucional', 'textarea', 'Mexico Accelerator Programme (MAP) · Una iniciativa de New Ventures en alianza con IKEA Social Entrepreneurship, con el apoyo de IKEA México.'],
        'logos_alianza' => ['Logos de la alianza', 'items', [
            ['nombre' => 'New Ventures', 'logo' => '', 'url' => 'https://nvgroup.org'],
            ['nombre' => 'IKEA Social Entrepreneurship', 'logo' => '', 'url' => 'https://www.ikeasocialentrepreneurship.org'],
            ['nombre' => 'IKEA México', 'logo' => '', 'url' => 'https://www.ikea.com/mx/es/'],
        ], ['sub' => ['nombre' => ['Nombre', 'text'], 'logo' => ['Logo', 'image'], 'url' => ['Enlace', 'url']]]],
    ],
    'Menú' => [
        'menu_cta' => ['Botón destacado del menú', 'text', 'Convocatoria 2027'],
    ],
    'Newsletter' => [
        'nl_titulo'  => ['Título', 'text', 'Historias y oportunidades de la Comunidad MAP'],
        'nl_texto'   => ['Texto', 'textarea', 'Recibe historias de empresas sociales, aprendizajes, convocatorias y oportunidades de colaboración en nuestro newsletter.'],
        'nl_cta'     => ['Botón', 'text', 'Suscribirme'],
        'nl_gracias' => ['Confirmación', 'text', 'Gracias por suscribirte.'],
    ],
    'Formularios' => [
        'form_gracias' => ['Confirmación de contacto', 'text', 'Gracias por escribirnos. Recibimos tu mensaje.'],
        'form_error'   => ['Mensaje de error', 'text', 'No pudimos enviar tu mensaje. Revisa los campos e intenta de nuevo.'],
    ],
]],

/* ============================================================ 00 INICIO */
'inicio' => ['titulo' => '00 · Inicio', 'ruta' => '/', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'MAP | Empresas sociales en México'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Conoce el MAP, plataforma de acompañamiento que fortalece empresas sociales en México mediante aceleración personalizada, comunidad y alianzas.'],
        'seo_imagen'      => ['Imagen para compartir (1200×630)', 'image', ''],
    ],
    'Hero' => [
        'hero_etiqueta' => ['Etiqueta', 'text', 'Detonando el potencial de impacto'],
        'hero_h1'       => ['Título H1', 'text', 'Empresas sociales sostenibles, con mayor potencial de impacto'],
        'hero_texto'    => ['Texto', 'textarea', 'El MAP es una plataforma de acompañamiento para empresas sociales o socioambientales en México. Integramos aceleración a la medida, acompañamiento post-aceleración y construcción de ecosistema para fortalecer sus negocios y ampliar su impacto social o socioambiental.'],
        'hero_cta'      => ['Botón', 'text', 'Conoce nuestra plataforma'],
        'hero_foto'     => ['Foto documental (horizontal, mín. 1920 px)', 'image', ''],
        'hero_persona'  => ['Etiqueta rosa con flecha (Nombre · Empresa). Vacío = no se muestra', 'text', ''],
    ],
    'Banner de convocatoria' => [
        'banner_titulo' => ['Título', 'text', 'Acelera tu empresa social con un plan a tu medida'],
        'banner_texto'  => ['Texto', 'textarea', '¿Tu negocio genera ingresos y responde a un reto social o socioambiental? Conoce la aceleración gratuita y personalizada del MAP para empresas sociales y cooperativas en crecimiento.'],
        'banner_cta'    => ['Botón', 'text', 'Conoce los requisitos y postúlate'],
        'banner_sticker'=> ['Sticker circular', 'text', 'Convocatoria 2027'],
    ],
    '¿Qué es el MAP?' => [
        'que_titulo' => ['Título', 'text', '¿Qué es el MAP?'],
        'que_texto'  => ['Texto', 'textarea', 'Desde 2020, el Mexico Accelerator Programme (MAP) es una iniciativa de New Ventures en alianza con IKEA Social Entrepreneurship, con el apoyo de IKEA México. Fortalecemos la viabilidad económica de empresas sociales que mejoran los medios de vida de comunidades en situación de vulnerabilidad. Así contribuimos a una sociedad más equitativa, inclusiva y sostenible.'],
        'que_cta'    => ['Enlace', 'text', 'Conoce quiénes somos'],
    ],
    'Cifras' => [
        'cifras_titulo' => ['Título', 'text', 'Desde 2020, detonando el potencial de impacto'],
        'cifras' => ['Cifras (publicar solo datos ratificados)', 'items', [
            ['numero' => '6', 'texto' => 'Generaciones acompañadas'],
            ['numero' => '50', 'texto' => 'Empresas sociales egresadas de las primeras cinco generaciones'],
            ['numero' => '48/50', 'texto' => 'Empresas de esas cinco generaciones que continuaban operando en 2026'],
        ], ['sub' => ['numero' => ['Número', 'text'], 'texto' => ['Descripción', 'text']]]],
    ],
    '¿Cómo quieres sumarte?' => [
        'sumarte_titulo' => ['Título', 'text', '¿Cómo quieres sumarte?'],
        'sumarte' => ['Tarjetas', 'items', [
            ['titulo' => 'Quiero fortalecer mi empresa social', 'texto' => 'Descubre la aceleración a la medida.', 'enlace' => 'Nuestra plataforma', 'url' => '/plataforma'],
            ['titulo' => 'Busco colaborar con empresas sociales', 'texto' => 'Explora soluciones de proveeduría, innovación y colaboración.', 'enlace' => 'Conoce evolve', 'url' => '/ecosistema#evolve'],
            ['titulo' => 'Quiero conocer el ecosistema', 'texto' => 'Encuentra historias, datos y aprendizajes de empresas sociales.', 'enlace' => 'MAP en movimiento', 'url' => '/historias'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'text'], 'enlace' => ['Texto del enlace', 'text'], 'url' => ['URL', 'url']]]],
    ],
    'Empresas sociales destacadas' => [
        'emp_titulo' => ['Título', 'text', 'Empresas sociales que están cambiando la forma de hacer [[negocios]]'],
        'emp_texto'  => ['Texto', 'textarea', 'Crear oportunidades de empleo digno, acercar a productores a nuevos mercados o recuperar materiales para cadenas de valor circulares son algunas de las soluciones que desarrollan las empresas sociales del MAP. Conoce cómo funcionan sus negocios y a quiénes benefician.'],
        'emp_cta'    => ['Enlace', 'text', 'Explora las empresas sociales'],
    ],
    'Componentes' => [
        'comp_titulo' => ['Título', 'text', 'Crecer tiene distintos caminos. [[Acompañamos el tuyo.]]'],
        'comp_texto'  => ['Texto', 'textarea', 'Tú conoces los retos de tu negocio. En el MAP escuchamos tus prioridades y construimos contigo un plan de acompañamiento que conecta tu estrategia empresarial con tu Teoría de Cambio.'],
        'comp_cta'    => ['Enlace', 'text', 'Descubre nuestra plataforma'],
    ],
    'evolve' => [
        'evolve_titulo' => ['Título', 'text', 'Conectamos soluciones de impacto con oportunidades de mercado'],
        'evolve_texto'  => ['Texto', 'textarea', 'A través de evolve, acercamos a empresas sociales y corporativos para explorar soluciones de proveeduría, innovación y colaboración. Conectamos sus capacidades con las necesidades de las cadenas de valor.'],
        'evolve_cta'    => ['Botón', 'text', 'Explora oportunidades de colaboración'],
        'evolve_foto'   => ['Foto', 'image', ''],
    ],
    'Historias' => [
        'hist_titulo' => ['Título', 'text', 'Historias reales de negocios con impacto'],
        'hist_texto'  => ['Texto', 'textarea', '¿Qué decisiones permiten a una empresa social crecer? Escucha a las personas que la lideran y a quienes participan en sus soluciones. Historias, videos, podcast, Field Visits y Alumni Visits para conocer sus modelos de negocio y aprendizajes.'],
        'hist_cta'    => ['Enlace', 'text', 'Explora MAP en movimiento'],
    ],
    'Reportes' => [
        'rep_titulo' => ['Título', 'text', 'Lo que aprendemos junto a las empresas sociales'],
        'rep_texto'  => ['Texto', 'textarea', 'Consulta reportes y publicaciones sobre capacidades empresariales, medición de impacto, inclusión y colaboración entre empresas sociales y actores del ecosistema.'],
        'rep_cta'    => ['Enlace', 'text', 'Consulta reportes y recursos'],
    ],
]],

/* ============================================================ 01 NOSOTROS */
'nosotros' => ['titulo' => '01 · Nosotros', 'ruta' => '/nosotros', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Conoce el MAP'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Conoce el MAP: New Ventures en alianza con IKEA Social Entrepreneurship, con el apoyo de IKEA México, para fortalecer empresas sociales.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Encabezado' => [
        'h1'    => ['Título H1', 'text', 'Creemos en el potencial de las [[empresas sociales]]'],
        'intro' => ['Introducción', 'textarea', 'Desde 2020, New Ventures e IKEA Social Entrepreneurship colaboran, con el apoyo de IKEA México, para fortalecer empresas sociales en México. El Mexico Accelerator Programme (MAP) acompaña el crecimiento de negocios que integran soluciones a retos sociales o socioambientales y contribuyen a mejorar los medios de vida de comunidades en situación de vulnerabilidad.'],
        'foto'  => ['Foto', 'image', ''],
    ],
    'Propósito' => [
        'prop_titulo' => ['Título', 'text', 'Nuestro propósito: una sociedad más equitativa, inclusiva y sostenible en México'],
        'prop_texto'  => ['Texto', 'textarea', 'Creemos que cambiar la forma de hacer negocios puede cambiar el impacto que generamos. Las empresas sociales responden a retos sociales o socioambientales con soluciones basadas en el mercado. Fortalecer su viabilidad económica y rentabilidad ayuda a sostener y ampliar su impacto en comunidades en situación de vulnerabilidad.'],
    ],
    'Cómo trabajamos' => [
        'como_titulo' => ['Título', 'text', 'Cómo trabajamos'],
        'como_texto'  => ['Texto', 'textarea', 'Las personas emprendedoras lideran su recorrido. En el MAP escuchamos sus necesidades y construimos un plan a la medida, guiado por la estrategia del negocio y su Teoría de Cambio. Aportamos herramientas, experiencia y conexiones para fortalecer sus decisiones, su equipo y su capacidad de sostener el impacto.'],
        'como_cta'    => ['Botón', 'text', 'Conoce nuestra plataforma'],
    ],
    'Alianza' => [
        'alianza_titulo' => ['Título', 'text', 'New Ventures + IKEA Social Entrepreneurship, con el apoyo de IKEA México'],
        'alianza_intro'  => ['Introducción', 'textarea', 'Compartimos la visión de contribuir a una sociedad más equitativa, inclusiva y sostenible en México, fortaleciendo empresas sociales que amplían las oportunidades y mejoran los medios de vida de comunidades en situación de vulnerabilidad.'],
        'alianza' => ['Organizaciones', 'items', [
            ['nombre' => 'New Ventures', 'texto' => 'New Ventures es un grupo de impacto que articula aceleración, financiamiento e inteligencia de ecosistema para atender retos sociales y ambientales en América Latina. Su área de Aceleración fortalece empresas sociales y ambientales.', 'enlace' => 'Conoce New Ventures', 'url' => 'https://nvgroup.org'],
            ['nombre' => 'IKEA Social Entrepreneurship', 'texto' => 'IKEA Social Entrepreneurship impulsa el emprendimiento social para mejorar los medios de vida, fortalecer la igualdad y ampliar la inclusión mediante alianzas, conocimiento, redes y recursos.', 'enlace' => 'Conoce IKEA Social Entrepreneurship', 'url' => 'https://www.ikeasocialentrepreneurship.org'],
            ['nombre' => 'IKEA México', 'texto' => 'IKEA México apoya esta alianza y participa en las iniciativas vinculadas a su operación y al ecosistema local.', 'enlace' => '', 'url' => ''],
        ], ['sub' => ['nombre' => ['Nombre', 'text'], 'texto' => ['Texto', 'textarea'], 'enlace' => ['Texto del enlace', 'text'], 'url' => ['URL', 'url']]]],
    ],
    'Generaciones' => [
        'gen_titulo' => ['Título', 'text', 'Seis generaciones creciendo en comunidad'],
        'gen_texto'  => ['Texto', 'textarea', 'Desde 2020, seis generaciones de empresas sociales han formado parte del MAP. El acompañamiento se adapta a las necesidades de cada generación; la pertenencia a la Comunidad MAP comienza desde la selección y continúa después de la aceleración. Una vez MAP, siempre MAP.'],
        'gen_cta'    => ['Enlace', 'text', 'Conoce nuestros resultados'],
    ],
    'Equipo' => [
        'equipo_titulo' => ['Título', 'text', 'Las personas detrás del MAP'],
        'equipo_texto'  => ['Texto', 'textarea', 'Conoce al equipo de New Ventures que acompaña a las empresas sociales, a los Lead Mentors, Thought Partners de la red de IKEA y a quienes suman su experiencia en liderazgo, impacto, finanzas y alianzas.'],
    ],
]],

/* ============================================================ 02 PLATAFORMA */
'plataforma' => ['titulo' => '02 · Nuestra plataforma', 'ruta' => '/plataforma', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Acompañamiento MAP'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Conoce la aceleración a la medida, el acompañamiento post-aceleración y las oportunidades del ecosistema MAP.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Encabezado' => [
        'h1'    => ['Título H1', 'text', 'Acompañamiento a la medida de tu [[empresa social]]'],
        'intro' => ['Introducción', 'textarea', 'Liderar una empresa social implica tomar decisiones sobre estrategia, equipo, finanzas e impacto. Partimos de tus retos y prioridades para construir contigo un plan a la medida y conectar tu negocio con la Comunidad MAP y el ecosistema.'],
    ],
    '01 Aceleración personalizada' => [
        'c1_titulo' => ['Título', 'text', 'Aceleración personalizada'],
        'c1_bajada' => ['Bajada', 'text', 'Fortalece tu negocio con un plan construido a partir de tus retos y prioridades.'],
        'c1_texto'  => ['Texto', 'textarea', 'Durante aproximadamente 14 meses, las empresas seleccionadas participan en una aceleración gratuita que parte de un diagnóstico, una Teoría de Cambio y un plan de aceleración. Lead Mentors de New Ventures, Thought Partners de la red de IKEA, Learning Partners y especialistas aportan experiencia según el recorrido de cada empresa.'],
        'fortalecer_titulo' => ['Título de tarjetas', 'text', '¿Qué puedes fortalecer durante la aceleración?'],
        'fortalecer' => ['Tarjetas', 'items', [
            ['titulo' => 'Diagnóstico y mentoría estratégica', 'texto' => 'Define las prioridades de tu negocio y construye un plan a la medida con mentoría estratégica y seguimiento.'],
            ['titulo' => 'Teoría de Cambio y medición', 'texto' => 'Comprende cómo generas impacto, fortalece tu Teoría de Cambio y define indicadores para medir, decidir y comunicar.'],
            ['titulo' => 'Liderazgo', 'texto' => 'Desarrolla tus capacidades y las de tu equipo para liderar y tomar decisiones en esta etapa de crecimiento.'],
            ['titulo' => 'Experimentación', 'texto' => 'Pon a prueba ideas operativas o comerciales, aprende de los resultados y ajusta decisiones.'],
            ['titulo' => 'Summits', 'texto' => 'Comparte experiencias con otras empresas sociales, aprende entre pares y construye relaciones de confianza.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'textarea']]]],
        'herr_titulo' => ['Título herramientas', 'text', 'Herramientas y especialistas según tus necesidades'],
        'herr_texto'  => ['Texto herramientas', 'textarea', 'Según tu diagnóstico y los recursos disponibles, podrás acceder a mentorías técnicas, coaching, conexiones estratégicas y Financial Readiness: herramientas para comprender costos, precios, márgenes, flujo de caja y capital de trabajo.'],
        'herr_cta'    => ['Botón', 'text', 'Conoce la convocatoria'],
    ],
    '02 Post-aceleración' => [
        'c2_titulo' => ['Título', 'text', 'Acompañamiento post-aceleración'],
        'c2_bajada' => ['Bajada', 'text', 'Respaldo especializado para empresas sociales egresadas.'],
        'c2_texto'  => ['Texto', 'textarea', 'Al terminar la aceleración, las empresas sociales egresadas pueden seguir accediendo a mentorías especializadas, aprendizaje entre pares y conexiones según sus necesidades, etapa y recursos disponibles.'],
        'c2_items'  => ['Bloques', 'items', [
            ['titulo' => 'Red Colectiva', 'texto' => 'Al egresar del MAP podrás integrarte a Colectiva, la red que reúne a las empresas y emprendimientos acelerados por los programas de New Ventures y amplía sus espacios de aprendizaje, conexión y colaboración.'],
            ['titulo' => 'Investment Readiness', 'texto' => 'Acompañamos a empresas sociales egresadas elegibles a identificar sus necesidades de capital, fortalecer su modelo financiero y preparar una tesis de inversión basada en resultados e impacto. Investment Readiness se activa según criterios y recursos del programa.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'textarea']]]],
    ],
    '03 Ecosistema y financiamiento' => [
        'c3_titulo' => ['Título', 'text', 'Ecosistema y financiamiento'],
        'c3_bajada' => ['Bajada', 'text', 'Comunidad MAP, alianzas, vinculación y oportunidades de financiamiento.'],
        'c3_items'  => ['Bloques', 'items', [
            ['titulo' => 'Comunidad MAP', 'texto' => 'Desde la selección, formas parte de una comunidad de pertenencia y práctica: empresas sociales en aceleración y egresadas, equipo MAP, mentores, colaboradores de IKEA y aliados. Compartimos experiencias, retos y oportunidades de colaboración. Una vez MAP, siempre MAP.'],
            ['titulo' => 'evolve y MAP Fund', 'texto' => 'Conectamos empresas sociales con corporativos y opciones de financiamiento según etapa, pertinencia y elegibilidad.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'textarea']]]],
    ],
    'Comunicación (transversal)' => [
        'com_titulo' => ['Título', 'text', 'Comunica el impacto de tu empresa social'],
        'com_texto'  => ['Texto', 'textarea', 'Te acompañamos a explicar cómo funciona tu negocio, qué reto atiende y a quién beneficia. Fortalece tu narrativa de impacto y tus capacidades de comunicación a través de formación de portavoces, relaciones públicas y contenidos editoriales y audiovisuales.'],
        'com_cta'    => ['Botón', 'text', 'Explora ecosistema y alianzas'],
        'nota'       => ['Nota al pie', 'text', '* Acceso según necesidades, elegibilidad, recursos y condiciones del programa.'],
    ],
]],

/* ============================================================ 03 EMPRESAS SOCIALES */
'empresas' => ['titulo' => '03 · Empresas sociales', 'ruta' => '/empresas-sociales', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Directorio MAP'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Explora empresas sociales por generación, territorio y ámbitos de impacto.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Encabezado' => [
        'h1'    => ['Título H1', 'text', 'Conoce a las empresas sociales de la [[Comunidad MAP]]'],
        'intro' => ['Introducción', 'textarea', 'Una empresa social desarrolla soluciones basadas en el mercado para responder a retos sociales o socioambientales. Integra el impacto en el centro de su modelo de negocio y genera ingresos para sostener su operación y crecer, buscando ampliar el valor que crea para personas, comunidades o ecosistemas. Conoce a las empresas sociales que acompañamos en México.'],
    ],
    'Ámbitos' => [
        'amb_titulo' => ['Título', 'text', 'Tres ámbitos de impacto. La inclusión los conecta.'],
        'ambitos' => ['Ámbitos', 'items', [
            ['titulo' => 'Empleo inclusivo', 'texto' => 'Empresas que generan oportunidades laborales y de ingresos dignos, desarrollan capacidades y abren caminos a personas que enfrentan barreras de acceso al empleo.'],
            ['titulo' => 'Agricultura inclusiva y regenerativa', 'texto' => 'Soluciones que fortalecen a productores y comunidades rurales mediante prácticas agrícolas sostenibles, acceso a mercados y cadenas productivas inclusivas.'],
            ['titulo' => 'Economía circular inclusiva', 'texto' => 'Modelos que recuperan materiales, reducen residuos y aprovechan recursos, al tiempo que generan oportunidades económicas para las comunidades.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'textarea']]]],
        'amb_nota' => ['Nota', 'text', 'Una misma empresa social puede contribuir a más de un ámbito. Explora el directorio por generación, territorio, sector y ámbito de impacto.'],
    ],
    'Directorio' => [
        'dir_titulo' => ['Título', 'text', 'Directorio MAP'],
        'dir_vacio'  => ['Texto sin resultados', 'text', 'No encontramos empresas con esos filtros. Prueba con otra combinación.'],
    ],
    'Comunidad' => [
        'com_titulo' => ['Título', 'text', 'Una comunidad de empresas sociales que comparte y aprende'],
        'com_texto'  => ['Texto', 'textarea', 'Desde su selección, las empresas sociales se integran a una comunidad de pertenencia y de práctica que reúne a distintas generaciones, mentores, equipo MAP, colaboradores de IKEA y aliados.'],
        'com_cta'    => ['Botón', 'text', 'Conoce la Comunidad MAP'],
    ],
]],

/* ============================================================ 04 ECOSISTEMA */
'ecosistema' => ['titulo' => '04 · Ecosistema y alianzas', 'ruta' => '/ecosistema', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Alianzas y financiamiento'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Conoce la Comunidad MAP, evolve, MAP Fund y las oportunidades de colaboración con empresas sociales.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Encabezado' => [
        'h1'    => ['Título H1', 'text', 'Conectamos empresas sociales con [[oportunidades]]'],
        'intro' => ['Introducción', 'textarea', 'La inclusión también se construye en las cadenas de valor. Conectamos empresas sociales, corporativos, inversionistas, mentores y aliados para explorar oportunidades de proveeduría, innovación, aprendizaje y financiamiento.'],
    ],
    'Comunidad MAP' => [
        'comunidad_titulo' => ['Título', 'text', 'Comunidad MAP | Una vez MAP, siempre MAP'],
        'comunidad_texto'  => ['Texto', 'textarea', 'Desde su selección, las empresas sociales forman parte de una comunidad de pertenencia y práctica que reúne a empresas en aceleración y egresadas, equipo MAP, mentores, colaboradores de IKEA y aliados. Compartimos experiencias, aprendemos entre pares y construimos relaciones de confianza para explorar oportunidades de colaboración.'],
        'comunidad_cta'    => ['Botón', 'text', 'Conoce a las empresas sociales'],
        'comunidad_foto'   => ['Foto', 'image', ''],
    ],
    'evolve' => [
        'evolve_titulo' => ['Título', 'text', 'evolve | Conecta tus retos con soluciones de empresas sociales'],
        'evolve_texto'  => ['Texto', 'textarea', 'evolve es la red de vinculación del MAP con corporativos y aliados. Mediante encuentros, conexiones a demanda y seguimiento, acercamos las soluciones de las empresas sociales a los retos de proveeduría, innovación y colaboración de tu organización.'],
        'evolve_cta'    => ['Botón', 'text', 'Solicita una conexión'],
        'evolve_foto'   => ['Foto', 'image', ''],
    ],
    'MAP Fund' => [
        'fund_titulo' => ['Título', 'text', 'MAP Fund | Financiamiento para negocios con impacto'],
        'fund_texto'  => ['Texto', 'textarea', 'MAP Fund es un mecanismo de financiamiento mixto (blended finance) entre IKEA Social Entrepreneurship y Viwala, empresa vinculada a New Ventures. Las empresas sociales egresadas elegibles pueden solicitar crédito para capital de trabajo o crecimiento, sujeto a evaluación y aprobación.'],
        'fund_cta'    => ['Botón', 'text', 'Conoce las oportunidades de financiamiento'],
        'fund_url'    => ['URL del botón', 'url', 'https://www.ikeasocialentrepreneurship.org/en/news/introducing-the-map-fund'],
    ],
    'Field Visits' => [
        'field_titulo' => ['Título', 'text', 'Field Visits | Conoce el impacto desde el territorio'],
        'field_texto'  => ['Texto', 'textarea', 'Visita los territorios donde las empresas sociales desarrollan sus soluciones. Conoce sus modelos de negocio, capacidades e impacto, y explora oportunidades de colaboración con ellas.'],
        'field_cta'    => ['Botón', 'text', 'Conoce nuestras visitas'],
        'field_foto'   => ['Foto', 'image', ''],
    ],
    'Aliados' => [
        'aliados_titulo' => ['Título', 'text', 'Aliados estratégicos'],
    ],
    'Formulario de alianzas' => [
        'form_titulo' => ['Título', 'text', '¿Qué reto podemos abordar juntos?'],
        'form_texto'  => ['Texto', 'textarea', '¿Buscas proveedores con impacto, soluciones de economía circular o formas de fortalecer cadenas productivas inclusivas? Cuéntanos el reto de tu organización. Exploremos posibles colaboraciones con empresas sociales del MAP.'],
        'form_cta'    => ['Botón', 'text', 'Conversemos'],
    ],
]],

/* ============================================================ 05 IMPACTO */
'impacto' => ['titulo' => '05 · Impacto', 'ruta' => '/impacto', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Resultados MAP'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Consulta la trayectoria del MAP, resultados empresariales y evidencia de impacto de las empresas sociales en personas y comunidades.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Encabezado' => [
        'h1'    => ['Título H1', 'text', 'Desde 2020, detonando el potencial de [[impacto]]'],
        'intro' => ['Introducción', 'textarea', 'Acompañamos a empresas sociales para fortalecer sus negocios y su capacidad de generar impacto. Aquí puedes conocer los resultados de ese acompañamiento y el valor que sus soluciones generan para las personas y comunidades en situación de vulnerabilidad.'],
    ],
    'Trayectoria' => [
        'tray_titulo' => ['Título', 'text', 'Nuestra trayectoria'],
        'trayectoria' => ['Indicadores', 'items', [
            ['numero' => '6', 'titulo' => 'generaciones', 'texto' => 'Acompañadas desde 2020.'],
            ['numero' => '50', 'titulo' => 'empresas sociales egresadas', 'texto' => 'Primeras cinco generaciones.'],
            ['numero' => '48 de 50', 'titulo' => '(96%)', 'texto' => 'Continuaban operando según seguimiento interno 2026.'],
        ], ['sub' => ['numero' => ['Número', 'text'], 'titulo' => ['Etiqueta', 'text'], 'texto' => ['Alcance y fuente', 'text']]]],
    ],
    'Quinta generación' => [
        'g5_titulo' => ['Título', 'text', '¿Qué fortalecieron las empresas sociales de la quinta generación?'],
        'g5' => ['Datos', 'items', [
            ['numero' => '356 h', 'texto' => 'Mentoría especializada con 10 empresas sociales que concluyeron su recorrido.'],
            ['numero' => '9 de 10', 'texto' => 'Empresas mejoraron su claridad estratégica.'],
            ['numero' => '9 de 10', 'texto' => 'Participantes reportaron mejoras en liderazgo.'],
            ['numero' => '8 de 10', 'texto' => 'Empresas reportaron mejoras en el uso de datos de impacto para tomar decisiones.'],
        ], ['sub' => ['numero' => ['Número', 'text'], 'texto' => ['Qué observamos', 'text']]]],
        'g5_nota' => ['Nota', 'text', 'Quinta generación. Resultados del acompañamiento y autorreporte según indicador.'],
    ],
    'Personas y comunidades' => [
        'personas_titulo' => ['Título', 'text', 'El impacto en personas y comunidades'],
        'personas_texto'  => ['Texto', 'textarea', 'Las empresas sociales del MAP crean oportunidades de ingresos y empleo digno, amplían el acceso a bienes y servicios, fortalecen a productores y desarrollan soluciones de economía circular. Conocer a quiénes benefician y cómo cambia su vida permite comprender el impacto de sus modelos de negocio. Los resultados corresponden a las empresas sociales y sus comunidades.'],
        'benef_numero' => ['Indicador destacado: cifra (vacío = no se muestra)', 'text', ''],
        'benef_texto'  => ['Indicador destacado: descripción', 'text', 'Personas beneficiarias de las soluciones de las empresas sociales MAP.'],
        'benef_fuente' => ['Indicador destacado: periodo, alcance y fuente', 'text', ''],
        'personas_cta' => ['Botón', 'text', 'Explora las empresas sociales'],
    ],
    'Reportes' => [
        'rep_titulo' => ['Título', 'text', 'Conoce la evidencia y los reportes de impacto'],
        'rep_texto'  => ['Texto', 'textarea', 'Consulta cómo se documentan las capacidades empresariales, las personas beneficiarias y los resultados de impacto social o socioambiental de las empresas sociales.'],
    ],
]],

/* ============================================================ 06 MAP EN MOVIMIENTO */
'galeria' => ['titulo' => '06b · Galería', 'ruta' => '/galeria', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Galería de empresas sociales'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Productos, servicios y personas detrás de las empresas sociales que forman parte del MAP.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Encabezado' => [
        'h1'    => ['Título H1', 'text', 'De emprendedor [[a emprendedor]]'],
        'intro' => ['Introducción', 'textarea', 'Productos, servicios y personas detrás de las empresas sociales que forman parte del MAP.'],
        'sticker_portada' => ['Sticker de portada (PNG transparente)', 'image', '/assets/img/galeria/portada-de-emprendedor.webp'],
    ],
    'Inicio' => [
        'tira_titulo' => ['Título de la tira de stickers en Inicio', 'text', 'Hecho por empresas sociales MAP'],
        'tira_cta'    => ['Botón de la tira', 'text', 'Ver galería'],
    ],
]],

'historias' => ['titulo' => '06 · MAP en movimiento', 'ruta' => '/historias', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'MAP en movimiento'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Historias, videos, podcast, medios y aprendizajes de empresas sociales y aliados del MAP.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Encabezado' => [
        'h1'    => ['Título H1', 'text', 'Otras formas de hacer negocios. [[Historias reales.]]'],
        'intro' => ['Introducción', 'textarea', '¿Cómo llega una empresa social a nuevos mercados? ¿Qué decisiones le permiten sostener su impacto? Escucha a las personas emprendedoras, a quienes participan de sus soluciones y a los aliados que colaboran con ellas. Aquí reunimos historias, videos, podcast y aprendizajes de las generaciones del MAP.'],
    ],
    'Categorías' => [
        'categorias' => ['Entradilla por categoría', 'items', [
            ['clave' => 'historia', 'titulo' => 'Historias de impacto', 'texto' => 'Conoce los retos, modelos de negocio y decisiones que están dando forma al crecimiento de las empresas sociales.'],
            ['clave' => 'video', 'titulo' => 'Videoteca', 'texto' => 'Escucha a las personas que lideran las empresas sociales y a quienes participan de sus soluciones.'],
            ['clave' => 'podcast', 'titulo' => 'Podcast', 'texto' => 'Conversaciones con empresas sociales sobre negocio, impacto y crecimiento.'],
            ['clave' => 'alumni', 'titulo' => 'Alumni Visits', 'texto' => 'Regresamos a los territorios de las empresas sociales egresadas para conocer su evolución y documentar su impacto.'],
            ['clave' => 'field', 'titulo' => 'Field Visits', 'texto' => 'Conoce las soluciones en territorio y las oportunidades de colaboración que surgen al conectar actores.'],
            ['clave' => 'comunidad', 'titulo' => 'Comunidad MAP', 'texto' => 'Encuentros, Summits y aprendizajes compartidos entre generaciones.'],
            ['clave' => 'medios', 'titulo' => 'MAP en los medios', 'texto' => 'Explora entrevistas, reportajes y conversaciones públicas sobre empresas sociales y su impacto.'],
            ['clave' => 'conocimiento', 'titulo' => 'Conocimiento', 'texto' => 'Publicaciones y aprendizajes sobre acompañamiento, modelos de negocio y construcción de ecosistema.'],
        ], ['sub' => ['clave' => ['Clave (no cambiar)', 'text'], 'titulo' => ['Título visible', 'text'], 'texto' => ['Entradilla', 'textarea']]]],
    ],
    'Sala de prensa' => [
        'prensa_titulo'  => ['Título', 'text', 'Sala de prensa'],
        'prensa_texto'   => ['Texto', 'textarea', '¿Quieres conocer más sobre una empresa social, entrevistar a las personas que la lideran o explorar una historia sobre emprendimiento social en México? Encuentra información institucional y recursos para medios.'],
        'prensa_kit'     => ['Media kit (PDF o ZIP enlazado)', 'file', ''],
        'prensa_kit_cta' => ['Botón media kit', 'text', 'Descargar media kit'],
        'prensa_email'   => ['Correo de prensa', 'text', ''],
    ],
]],

/* ============================================================ 07 CONVOCATORIA */
'convocatoria' => ['titulo' => '07 · Convocatoria', 'ruta' => '/convocatoria', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Aceleración MAP 2027'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Conoce la aceleración gratuita y a la medida para empresas sociales en crecimiento en México. Consulta requisitos y postula tu empresa.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Estados (banner y landing)' => [
        'estado_proxima_texto'   => ['Próxima · texto', 'textarea', 'Conoce el acompañamiento a la medida para empresas sociales y recibe noticias de la próxima convocatoria.'],
        'estado_proxima_cta'     => ['Próxima · botón', 'text', 'Registra tu interés'],
        'estado_proxima_sticker' => ['Próxima · sticker', 'text', 'Próxima convocatoria'],
        'estado_abierta_texto'   => ['Abierta · texto', 'textarea', 'Conoce los requisitos de la séptima generación.'],
        'estado_abierta_cta'     => ['Abierta · botón', 'text', 'Postula tu empresa'],
        'estado_abierta_sticker' => ['Abierta · sticker', 'text', '¡Postúlate!'],
        'estado_ultimos_texto'   => ['Últimos días · texto', 'textarea', 'Últimos días para postular tu empresa social al MAP. Revisa las bases y completa tu postulación.'],
        'estado_ultimos_cta'     => ['Últimos días · botón', 'text', 'Completa tu postulación'],
        'estado_ultimos_sticker' => ['Últimos días · sticker', 'text', 'Últimos días'],
        'estado_cerrada_texto'   => ['Cerrada · texto', 'textarea', 'La convocatoria ha concluido. Gracias por compartir tu modelo de negocio e impacto. Conoce las siguientes etapas del proceso.'],
        'estado_cerrada_cta'     => ['Cerrada · botón', 'text', 'Consulta el proceso'],
        'estado_cerrada_sticker' => ['Cerrada · sticker', 'text', 'Convocatoria cerrada'],
        'estado_nueva_texto'     => ['Nueva generación · texto', 'textarea', 'Conoce a las empresas sociales que inician su recorrido de acompañamiento en el MAP.'],
        'estado_nueva_cta'       => ['Nueva generación · botón', 'text', 'Explora la nueva generación'],
        'estado_nueva_sticker'   => ['Nueva generación · sticker', 'text', '¡Bienvenida 7ª gen!'],
    ],
    'Hero' => [
        'etiqueta' => ['Etiqueta', 'text', '7ª convocatoria nacional · MAP 2027'],
        'h1'       => ['Título H1', 'text', 'Acelera tu empresa social con un plan [[a tu medida]]'],
        'intro'    => ['Texto', 'textarea', 'Fortalece tu negocio, toma mejores decisiones y amplía el impacto social o socioambiental que generas. La séptima generación del MAP ofrece aceleración gratuita y personalizada a empresas sociales y cooperativas en crecimiento de todo México.'],
        'interes_label' => ['Próxima · etiqueta del correo', 'text', 'Correo para avisarte'],
        'interes_cta'   => ['Próxima · botón del formulario', 'text', 'Registrar interés'],
    ],
    'Datos clave' => [
        'datos' => ['Tarjetas', 'items', [
            ['etiqueta' => 'Postulaciones', 'valor' => '[Fechas por ratificar]'],
            ['etiqueta' => 'Costo', 'valor' => 'Gratuita'],
            ['etiqueta' => 'Modalidad', 'valor' => 'Híbrida · ~14 meses'],
            ['etiqueta' => 'Cupo', 'valor' => 'Hasta 10 empresas'],
        ], ['sub' => ['etiqueta' => ['Etiqueta', 'text'], 'valor' => ['Valor', 'text']]]],
    ],
    'Repensar' => [
        'rep_titulo' => ['Título', 'text', 'Repensar lo que significa crecer con impacto'],
        'rep_texto'  => ['Texto', 'textarea', 'Incorporar a más productores, generar empleo digno, recuperar más materiales o llegar a nuevos mercados. Crecer tiene distintos caminos para una empresa social. Tu estrategia de negocio y el impacto que buscas generar orientan nuestro acompañamiento.'],
        'perfil_titulo' => ['Recuadro · título', 'text', '¿Tengo una empresa social?'],
        'perfil_texto'  => ['Recuadro · texto', 'textarea', 'Si tu empresa genera ingresos con soluciones a retos sociales o socioambientales y contribuye a mejorar los medios de vida de comunidades en situación de vulnerabilidad, queremos conocerla. Puedes revisar el perfil aunque todavía no utilices la denominación de empresa social.'],
    ],
    'Ámbitos' => [
        'amb_titulo' => ['Título', 'text', 'Distintos negocios. Tres ámbitos de impacto. La inclusión los conecta.'],
        'ambitos' => ['Ámbitos', 'items', [
            ['titulo' => 'Empleo inclusivo', 'texto' => 'Generas oportunidades de trabajo digno, ingresos y desarrollo de capacidades, o impulsas el comercio justo.'],
            ['titulo' => 'Agricultura inclusiva y regenerativa', 'texto' => 'Fortaleces a productores, prácticas sostenibles, acceso a mercados y sistemas alimentarios.'],
            ['titulo' => 'Economía circular inclusiva', 'texto' => 'Aprovechas recursos y materiales, reduces residuos y generas oportunidades económicas.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'textarea']]]],
        'amb_nota' => ['Nota', 'textarea', 'Las soluciones pueden contribuir a más de un ámbito y generar valor para comunidades en situación de vulnerabilidad, incluidas comunidades rurales e indígenas, mujeres con bajos ingresos, comunidades urbanas marginadas, personas con discapacidad, migrantes, población LGBTI+, juventudes en contextos vulnerables y personas mayores.'],
    ],
    'Requisitos' => [
        'req_titulo' => ['Título', 'text', '¿Tu empresa cumple con los requisitos?'],
        'requisitos' => ['Requisitos', 'items', [
            ['texto' => 'Está legalmente constituida, en operación y en crecimiento.'],
            ['texto' => 'Integra impacto social o socioambiental en su modelo de negocio.'],
            ['texto' => 'Tiene potencial de escala y una ruta hacia la sostenibilidad financiera.'],
            ['texto' => 'Cuenta con capacidad operativa y un equipo comprometido.'],
        ], ['sub' => ['texto' => ['Requisito', 'text']]]],
        'req_ref_titulo' => ['Recuadro · título', 'text', 'Requisitos de referencia'],
        'req_ref_texto'  => ['Recuadro · texto', 'textarea', 'Al menos 2 años de operación en México y ventas anuales comprobables de $1 millón MXN como mínimo. Sujeto a bases.'],
        'bases_cta'      => ['Enlace a bases', 'text', 'Consulta las bases de participación'],
        'bases_pdf'      => ['Bases de participación (PDF)', 'file', ''],
    ],
    'Beneficios' => [
        'ben_titulo' => ['Título', 'text', '¿Qué puedes fortalecer durante tu [[aceleración?]]'],
        'beneficios' => ['Tarjetas', 'items', [
            ['titulo' => 'Estrategia y mentoría', 'texto' => 'Define hacia dónde crecer y toma decisiones con Lead Mentors de New Ventures y Thought Partners de la red de IKEA.'],
            ['titulo' => 'Liderazgo', 'texto' => 'Desarrolla tus capacidades y las de tu equipo para liderar el crecimiento.'],
            ['titulo' => 'Medición de impacto', 'texto' => 'Comprende y mide tu impacto con una Teoría de Cambio e indicadores para tomar decisiones y comunicar.'],
            ['titulo' => 'Experimentación', 'texto' => 'Pon a prueba nuevas oportunidades, aprende y fortalece tu modelo de negocio.'],
            ['titulo' => 'Summits', 'texto' => 'Aprende de otras empresas sociales, comparte experiencias y construye relaciones de confianza.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'textarea']]]],
        'ben_nota' => ['Nota', 'textarea', 'Según tu diagnóstico y la disponibilidad, podrás acceder también a mentorías técnicas, coaching, Financial Readiness (herramientas para comprender tus finanzas) y conexiones estratégicas.'],
    ],
    'Recorrido' => [
        'rec_titulo' => ['Título', 'text', 'Así será tu recorrido de aceleración'],
        'rec_texto'  => ['Texto', 'textarea', 'Diseñamos contigo un plan según los retos de tu empresa. La aceleración es gratuita para las seleccionadas. Modalidad híbrida: aproximadamente 14 meses, alrededor de dos sesiones virtuales al mes y cuatro encuentros presenciales en México. Participan al menos dos personas fundadoras o líderes por empresa.'],
        'fases' => ['Fases', 'items', [
            ['titulo' => 'Fundamentos y alineación', 'texto' => 'Diagnóstico, Teoría de Cambio, plan de aceleración, Opening Summit, mentorías y liderazgo.'],
            ['titulo' => 'Consolidación, experimentación y conexiones', 'texto' => 'Pruebas, mentorías, Mid-term Summit, Closing Summit, diagnóstico final y plan de continuidad.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'textarea']]]],
    ],
    'Experimentación y comunidad' => [
        'extras' => ['Recuadros', 'items', [
            ['titulo' => '¿Qué idea de negocio te gustaría poner a prueba?', 'texto' => 'Durante la experimentación podrás probar una hipótesis operativa o comercial, aprender de los resultados y ajustar tu estrategia. El capital semilla para desarrollar un piloto está sujeto a las condiciones del programa.'],
            ['titulo' => 'Una comunidad de la que formas parte desde el primer día', 'texto' => 'Desde tu selección, te integras a la Comunidad MAP: comparte experiencias con empresas sociales de distintas generaciones, mentores y aliados. Explora colaboraciones con corporativos a través de evolve y fortalece tu narrativa de impacto. Al egresar, si cumples los criterios, podrás solicitar crédito vía MAP Fund, sujeto a evaluación y aprobación.'],
            ['titulo' => 'Tu historia con el MAP continúa', 'texto' => 'Al terminar la aceleración, podrás acceder a mentorías especializadas, aprendizaje entre pares e Investment Readiness según tus necesidades y criterios. También podrás integrarte a Red Colectiva. Tu pertenencia a la Comunidad MAP continúa. Una vez MAP, siempre MAP.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'textarea']]]],
    ],
    'Quinta generación' => [
        'g5_titulo' => ['Título', 'text', 'Así se fortalecieron las empresas sociales de la quinta generación'],
        'g5' => ['Datos', 'items', [
            ['numero' => '9 de 10', 'texto' => 'empresas mejoraron su claridad estratégica'],
            ['numero' => '9 de 10', 'texto' => 'participantes reportaron mejoras en liderazgo'],
            ['numero' => '8 de 10', 'texto' => 'empresas mejoraron el uso de datos de impacto para decidir'],
            ['numero' => '356 h', 'texto' => 'de mentoría especializada'],
        ], ['sub' => ['numero' => ['Número', 'text'], 'texto' => ['Texto', 'text']]]],
        'g5_cta' => ['Enlace', 'text', 'Conoce a las empresas sociales'],
    ],
    'Proceso' => [
        'proc_titulo' => ['Título', 'text', 'Tu camino hacia la séptima generación'],
        'pasos' => ['Pasos', 'items', [
            ['titulo' => 'Postula tu empresa', 'texto' => 'Completa el formulario inicial.'],
            ['titulo' => 'Cuéntanos más', 'texto' => 'Si avanzas, comparte información sobre tu negocio, impacto y necesidades.'],
            ['titulo' => 'Conversemos', 'texto' => 'Si tu empresa es preseleccionada, participa en una entrevista con el equipo MAP.'],
            ['titulo' => 'Conoce los resultados', 'texto' => 'El Comité de Selección evalúa las postulaciones y recibirás una respuesta.'],
            ['titulo' => 'Comienza tu recorrido', 'texto' => 'Las empresas seleccionadas inician su aceleración.'],
        ], ['sub' => ['titulo' => ['Título', 'text'], 'texto' => ['Texto', 'text']]]],
    ],
    'FAQ' => [
        'faq_titulo' => ['Título', 'text', 'Resolvemos tus dudas'],
        'faq_texto'  => ['Texto', 'text', 'Las respuestas no sustituyen las bases de participación.'],
    ],
    'CTA final' => [
        'final_titulo' => ['Título', 'text', 'Tu empresa social puede ser parte de la séptima generación del MAP'],
    ],
]],

/* ============================================================ CONTACTO */
'contacto' => ['titulo' => 'Contacto', 'ruta' => '/contacto', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Contacto MAP'],
        'seo_descripcion' => ['Metadescripción', 'textarea', '¿Tienes dudas sobre la convocatoria, buscas colaborar con empresas sociales o quieres conocer más del MAP? Escríbenos.'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Contenido' => [
        'h1'      => ['Título H1', 'text', 'Escríbenos'],
        'intro'   => ['Texto', 'textarea', '¿Tienes dudas sobre la convocatoria, buscas colaborar con empresas sociales o quieres conocer más del MAP? Escríbenos.'],
        'motivos' => ['Motivos de contacto', 'items', [
            ['texto' => 'Convocatoria'], ['texto' => 'Colaboración con empresas sociales'], ['texto' => 'Prensa y medios'], ['texto' => 'Otro'],
        ], ['sub' => ['texto' => ['Motivo', 'text']]]],
        'cta'     => ['Botón', 'text', 'Enviar mensaje'],
    ],
]],

/* ============================================================ AVISO DE PRIVACIDAD */
'privacidad' => ['titulo' => 'Aviso de privacidad', 'ruta' => '/aviso-de-privacidad', 'secciones' => [
    'SEO' => [
        'seo_titulo'      => ['Título SEO', 'text', 'Aviso de privacidad'],
        'seo_descripcion' => ['Metadescripción', 'textarea', 'Aviso de privacidad del Mexico Accelerator Programme (MAP).'],
        'seo_imagen'      => ['Imagen para compartir', 'image', ''],
    ],
    'Contenido' => [
        'h1'    => ['Título H1', 'text', 'Aviso de privacidad'],
        'texto' => ['Texto completo (separa párrafos con una línea en blanco)', 'textarea', '[Texto del aviso de privacidad pendiente. Lo proporciona New Ventures.]'],
        'fecha' => ['Última actualización', 'text', ''],
    ],
]],

];
