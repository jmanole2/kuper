// Genera los correos HTML de prospección: node correos/build.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const FIRMA = { nombre: 'Juan Manuel Arriaga', email: 'juan.a@kuper.mx', web: 'kuper.media' };
const P = 'margin:0 0 14px;font-size:15.5px;line-height:1.6;color:#2b2925';

const correos = [
  {
    slug: 'olcina', para: 'info@olcinajoyeros.com',
    asunto: 'Una asistente que atiende las llamadas de Olcina',
    preheader: 'Os he preparado una demo: llamad a Carmen y probad cómo atiende a vuestros clientes.',
    negocio: 'Olcina Joyeros', asistente: 'Carmen',
    titulo: 'Carmen atiende las llamadas de Olcina, a cualquier hora',
    parrafos: [
      'Hola, soy Juan, de Kuper Media. Creamos asistentes de IA para negocios locales.',
      'Mirando <b>olcinajoyeros.com</b> vi que aparecen dos horarios distintos y que todavía se anuncia la colección 2015-2016. Cuando la web no resuelve las dudas, el cliente llama, y si en ese momento nadie puede atender, la llamada se pierde.',
      'Por eso os he preparado una demo de <b>Carmen</b>, una asistente de voz con IA que contesta vuestras llamadas a cualquier hora: responde sobre joyas, relojes, arreglos, grabados y encargos a medida, y da cita en el taller.',
    ],
    chips: ['Joyas y relojes', 'Arreglos y pilas', 'Grabados', 'Encargos a medida', 'Citas en el taller', '24 horas'],
    cierre: 'Si os gusta, os lo enseño por videollamada<br>en 15 minutos, cuando mejor os venga.',
  },
  {
    slug: 'jampe', para: 'info@jampe.es',
    asunto: 'Tres detalles en jampe.es (y una idea)',
    preheader: 'Tres arreglos rápidos para vuestra web y una demo de Elena, vuestra asistente de voz.',
    negocio: 'Jampe Joyeros', asistente: 'Elena',
    titulo: 'Tres detalles en vuestra web y una idea para las llamadas',
    parrafos: [
      'Hola, soy Juan, de Kuper Media. Creamos asistentes de IA para negocios locales.',
      'Entré en <b>jampe.es</b> y vi tres detalles que restan confianza a la tienda:',
      '<span style="display:block;padding-left:14px;border-left:3px solid #d7ff3f">1. El aviso de cookies muestra «{title}» sin rellenar.<br>2. Siguen publicadas las ofertas del Black Friday de 2024.<br>3. El correo de contacto enlaza a una dirección distinta de la que se ve.</span>',
      'Son arreglos rápidos. Lo que os propongo además es <b>Elena</b>, una asistente de voz con IA que atiende vuestras llamadas a cualquier hora: habla de joyas artesanales a medida y de joyas heredadas, y da cita para visitar el taller de Moralzarzal. Os he preparado una demo para que la probéis.',
    ],
    chips: ['Joyas artesanales a medida', 'Joyas heredadas', 'Citas en Moralzarzal', '24 horas'],
    cierre: '¿Os mando una propuesta corta?<br>Y si preferís, os lo enseño por videollamada.',
  },
  {
    slug: 'heral', para: 'formulario de heraljoyeros.com (versión HTML por si conseguís un email)',
    asunto: 'Una asistente para las llamadas de Heral Joyeros',
    preheader: 'Os he preparado una demo de Paula: llamadla y probad cómo atiende a vuestros clientes.',
    negocio: 'Heral Joyeros', asistente: 'Paula',
    titulo: 'Paula responde por vuestro taller, a cualquier hora',
    parrafos: [
      'Hola, soy Juan, de Kuper Media. Creamos asistentes de IA para negocios locales.',
      'Me gusta el trabajo de vuestro taller, pero la portada de <b>heraljoyeros.com</b> no muestra dirección, teléfono ni precios orientativos, y quien busca un anillo de compromiso suele decidirse rápido.',
      'Os he preparado una demo de <b>Paula</b>, una asistente de voz con IA que atiende vuestras llamadas a cualquier hora: responde sobre reparaciones, restauración de piezas antiguas y anillos de compromiso.',
    ],
    chips: ['Reparaciones', 'Restauración de piezas antiguas', 'Anillos de compromiso', '24 horas'],
    cierre: '¿Os lo enseño por videollamada en 15 minutos?',
  },
  {
    slug: 'galapagos', para: 'info@inmogalapagos.com',
    asunto: 'El botón de correo de vuestra web',
    preheader: 'Una letra de menos en vuestro enlace de correo, y una demo de Marta, vuestra asistente de voz.',
    negocio: 'Inmobiliaria Galápagos', asistente: 'Marta',
    titulo: 'Una letra de menos y una idea para las llamadas',
    parrafos: [
      'Hola, soy Juan, de Kuper Media. Creamos asistentes de IA para negocios locales.',
      'Revisando <b>inmogalapagos.com</b> vi que el botón de correo apunta a «inmo<b>glapagos</b>.com», con una letra de menos, así que algunos mensajes de clientes podrían no estar llegándoos.',
      'Además, os he preparado una demo de <b>Marta</b>, una asistente de voz con IA que atiende vuestras llamadas a cualquier hora: atiende a quien quiere vender, alquilar o invertir y a propietarios que buscan gestión de alquileres, y agenda valoraciones y visitas.',
    ],
    chips: ['Venta', 'Alquiler', 'Inversión', 'Gestión de alquileres', 'Valoraciones y visitas', '24 horas'],
    cierre: 'Si os encaja, os lo enseño por videollamada<br>en 15 minutos.',
  },
  {
    slug: 'urbandomus', para: 'ud@urbandomus.es',
    asunto: 'El teléfono de urbandomus.es',
    preheader: 'El número de vuestra web marca otro distinto desde el móvil. Os lo cuento.',
    negocio: 'Urban Domus', asistente: 'Sara',
    titulo: 'El teléfono de vuestra web marca otro número',
    parrafos: [
      'Hola, soy Juan, de Kuper Media. Creamos asistentes de IA para negocios locales.',
      'En <b>urbandomus.es</b> se ve el <b>91 133 68 47</b>, pero al pulsarlo desde el móvil marca el <b>603 10 81 24</b>. Si no es a propósito, puede que estéis perdiendo llamadas de propietarios.',
      'Os he preparado una demo de <b>Sara</b>, una asistente de voz con IA que atiende esas llamadas a cualquier hora: habla de la venta de pisos en Chamberí, ofrece la valoración gratuita y resuelve dudas sobre herencias, VPO e hipotecas.',
    ],
    chips: ['Venta en Chamberí', 'Valoración gratuita', 'Herencias', 'VPO', 'Hipotecas', '24 horas'],
    cierre: '¿Os lo cuento en 15 minutos por videollamada?',
  },
  {
    slug: 'assyss', para: 'assyss@assyss.com',
    asunto: 'El aviso legal de assyss.com',
    preheader: 'Vuestro aviso legal sigue con datos de ejemplo. Os lo cuento, junto con una demo de Laura.',
    negocio: 'Assyss Inmobiliarias', asistente: 'Laura',
    titulo: 'Vuestro aviso legal sigue con datos de ejemplo',
    parrafos: [
      'Hola, soy Juan, de Kuper Media. Creamos asistentes de IA para negocios locales.',
      'Entré en <b>assyss.com</b> y vi que el aviso legal todavía dice «Responsable: XXXXX», con un correo de ejemplo, y que los enlaces de privacidad y cookies no llevan a ninguna página.',
      'Es fácil de corregir. Lo que os propongo además es <b>Laura</b>, una asistente de voz con IA que atiende vuestras llamadas a cualquier hora sobre compra, venta, alquiler y traspasos, y agenda visitas y valoraciones. Os he preparado una demo para que la probéis.',
    ],
    chips: ['Compra y venta', 'Alquiler', 'Traspasos', 'Visitas y valoraciones', '24 horas'],
    cierre: '¿Os mando una propuesta?<br>Y si preferís, os lo enseño por videollamada.',
  },
  {
    slug: 'tkotacos', para: 'info@tkotacos.com',
    asunto: 'Una asistente para las llamadas de TKO',
    preheader: 'Os he preparado una demo de Alba: llamadla y probad cómo atiende a vuestros clientes.',
    negocio: 'TKO Tacos', asistente: 'Alba', saludo: 'Hola, equipo de TKO:',
    titulo: 'Alba atiende las llamadas de vuestros locales',
    parrafos: [
      'Soy Juan, de Kuper Media, una agencia de asistentes de IA, y mexicano, así que vuestros tacos me los tomo en serio.',
      'En <b>tkotacos.com</b> la carta completa es una imagen y los horarios de algunos locales no coinciden entre secciones, así que mucha gente acabará llamando para preguntar.',
      'Os he preparado una demo de <b>Alba</b>, una asistente de voz con IA que atiende las llamadas de vuestros locales: indica el más cercano de los más de 20, da horarios y carta, y explica que no hay reservas ni envío a domicilio.',
    ],
    chips: ['Local más cercano', 'Horarios', 'Carta', 'Reservas y envíos', '24 horas'],
    cierre: '¿Lo vemos en 20 minutos por videollamada?',
  },
];

const chip = (t) => `<span style="display:inline-block;background:#fff;border:1px solid #ddd7cc;border-radius:99px;padding:6px 12px;margin:0 6px 8px 0;font-size:13px;color:#1d1b18">${t}</span>`;

const html = (c) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${c.asunto}</title></head>
<body style="margin:0;background:#121110">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${c.preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#121110"><tr><td align="center" style="padding:26px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td align="center" style="background:#1d1b18;border-radius:24px 24px 0 0;padding:22px 0 6px"><img src="https://book.kuper.mx/esfera.gif" width="120" height="120" alt="Kuper Media" style="display:block;width:120px;height:120px;border:0"></td></tr>
<tr><td style="background:#efece6;padding:26px 26px 8px">
<div style="font:600 11px ui-monospace,Menlo,monospace;letter-spacing:.2em;color:#57534c;text-transform:uppercase">Demo para ${c.negocio}</div>
<div style="font-size:29px;font-weight:300;letter-spacing:-.03em;line-height:1.15;color:#1d1b18;margin:10px 0 18px">${c.titulo}</div>
${c.saludo ? `<p style="${P}">${c.saludo}</p>` : ''}${c.parrafos.map((t) => `<p style="${P}">${t}</p>`).join('')}</td></tr>
<tr><td style="background:#efece6;padding:2px 26px 22px">
<div style="background:#f6f3ed;border-radius:18px;padding:16px 18px 10px">
<div style="font-size:12.5px;color:#6f6a62;margin-bottom:10px">Lo que ${c.asistente} ya sabe hacer</div>${c.chips.map(chip).join('')}</div></td></tr>
<tr><td style="background:#1d1b18;border-radius:0 0 24px 24px;padding:26px 24px" align="center">
<a href="https://llamadas.kuper.media/${c.slug}" style="display:inline-block;background:#d7ff3f;color:#1d1b18;font-weight:700;text-decoration:none;padding:15px 30px;border-radius:99px;font-size:16px">&#9742;&nbsp; Llamar a ${c.asistente}</a>
<div style="color:#d8d3ca;font-size:14px;line-height:1.5;margin-top:16px">${c.cierre}</div>
<div style="color:#a39d93;font-size:12.5px;line-height:1.6;margin-top:18px;border-top:1px solid #34312c;padding-top:16px">
<b style="color:#efece6">${FIRMA.nombre}</b> · Kuper Media<br><a href="mailto:${FIRMA.email}" style="color:#d7ff3f;text-decoration:none">${FIRMA.email}</a> · <a href="https://${FIRMA.web}" style="color:#a39d93;text-decoration:none">${FIRMA.web}</a></div>
</td></tr>
<tr><td align="center" style="padding:14px 10px;color:#6f6a62;font-size:11px;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif">Si no queréis recibir más correos nuestros, respondednos «no» y no volveremos a escribiros.</td></tr>
</table></td></tr></table></body></html>
`;

correos.forEach((c, i) => {
  const file = join(DIR, `${String(i + 1).padStart(2, '0')}-${c.slug}.html`);
  writeFileSync(file, html(c));
  console.log(`${file}  ->  ${c.para}  |  Asunto: ${c.asunto}`);
});
