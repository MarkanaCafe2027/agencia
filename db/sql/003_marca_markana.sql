-- 003_marca_markana.sql · solo en la base markana. Paso 3 del plan.
-- Correcciones (CLAUDE.md, corrección 1): color_hex '#34C29A'; colores y tipografías
-- copiados de markana_marca/tokens.json; claves de Figma del libro de marca.
-- Si cambia tokens.json, cambia también este script (la prueba db/test lo compara).

insert into marca (slug, nombre, color_hex, figma_file_key, figma_node_id,
                   propuesta, publico, tono, colores, tipografias, productos, reglas)
values (
  'markana', 'Markana Café', '#34C29A', 'g9NFf0yzmwERBWEDKtWcGh', '147:632',
  'Coffee cart en Lima que lleva cafés y frappés hechos al momento a eventos: cumpleaños, baby showers, bautizos, reuniones en casa y eventos de empresa. No tiene local fijo ni horario del día. Un buen café donde estés.',
  'Mamás y papás de 25 a 44 años que celebran, y empresas (RR. HH. y marketing). Público principal en Instagram: de 25 a 34 años. Los distritos son la zona de servicio, no lugares donde se para el carrito.',
  'Hablamos de tú; frases cortas, una idea por frase; cálidos, no empalagosos. Nada de mayúsculas gritadas ni tecnicismos.',
  $json${
  "verde_markana": {
    "hex": "#34C29A",
    "rgb": [
      52,
      194,
      154
    ],
    "cmyk": [
      68,
      0,
      52,
      0
    ],
    "rol": "Primario: la cara de la marca"
  },
  "verde_oscuro": {
    "hex": "#12916B",
    "rgb": [
      18,
      145,
      107
    ],
    "cmyk": [
      82,
      7,
      66,
      17
    ],
    "rol": "Secundario: títulos, textos y detalles sobre blanco"
  },
  "negro": {
    "hex": "#1B1B1B",
    "rgb": [
      27,
      27,
      27
    ],
    "cmyk": [
      70,
      65,
      64,
      75
    ],
    "rol": "Texto y fuerza"
  },
  "blanco": {
    "hex": "#FFFFFF",
    "rgb": [
      255,
      255,
      255
    ],
    "cmyk": [
      0,
      0,
      0,
      0
    ],
    "rol": "Fondos"
  },
  "verde_menta": {
    "hex": "#88DBC3",
    "rol": "Solo de fondo"
  },
  "menta_claro": {
    "hex": "#DDF5EC",
    "cmyk": [
      12,
      0,
      8,
      0
    ],
    "rol": "Fondos suaves"
  },
  "celeste": {
    "hex": "#8ED6EE",
    "cmyk": [
      40,
      0,
      4,
      0
    ],
    "rol": "Acento"
  }
}$json$::jsonb,
  $json${
  "titulos": {
    "familia": "Fredoka",
    "pesos": [
      "SemiBold",
      "Medium"
    ],
    "reglas": "Títulos grandes siempre en mayúsculas; frases cortas y precios; desde 14 pt",
    "url": "https://fonts.google.com/specimen/Fredoka",
    "licencia": "SIL Open Font License"
  },
  "textos": {
    "familia": "DM Sans",
    "pesos": [
      "Regular",
      "Medium",
      "Bold"
    ],
    "reglas": "Párrafos, descripciones, ingredientes, web y app, etiquetas pequeñas; Bold se usa poco",
    "url": "https://fonts.google.com/specimen/DM+Sans",
    "licencia": "SIL Open Font License"
  }
}$json$::jsonb,
  -- Precios pendientes (paso I0): sin precio, ningún agente escribe montos.
  $json$[
  {"nombre": "Cafés hechos al momento", "para": "adultos", "precio": null},
  {"nombre": "Frappés", "para": "adultos", "precio": null},
  {"nombre": "Frappé de chocolate o vainilla, sin café", "para": "niños", "precio": null},
  {"nombre": "Chocolatada", "para": "niños", "precio": null},
  {"nombre": "Bebidas frutales", "para": "niños", "precio": null}
]$json$::jsonb,
  $json${
  "ciudad": "Lima",
  "frase": "Un buen café donde estés",
  "llamados": [
    "Arma tu evento",
    "Reserva tu fecha",
    "Escríbenos por WhatsApp"
  ],
  "canal_contacto": "whatsapp",
  "llamados_prohibidos": [
    "te esperamos hoy",
    "hasta las 11"
  ],
  "precios": "Sin precios ni promociones con monto mientras marca.productos no tenga precios: se invita a cotizar por WhatsApp.",
  "testimonios": "Prohibido inventarlos: solo con la frase real de un cliente y una foto real del evento.",
  "video_segundos": {
    "min": 10,
    "max": 15
  },
  "redes": {
    "instagram": "@markanacafe",
    "facebook": "Familias y eventos sociales",
    "linkedin": "Empresas; paquete manual en 1200x1200 y 1200x627"
  },
  "logo": "Solo las versiones de markana_marca/logos/, sin estirar, girar, recolorear ni efectos. La IA nunca dibuja logos.",
  "antes_de_publicar": [
    "logo",
    "color",
    "letras",
    "foto",
    "texto",
    "contraste"
  ],
  "imagen": [
    "Luz natural de día. La bebida es la protagonista: manos y detalles (latte art, hielo, vasos).",
    "Fondos de jardín, madera o lino, claros y con tonos verdes. Con IA, también fondos blancos o negros con mucho aire.",
    "Nunca flash, noche, filtros fuertes, sepia, estilo vintage, marrones, tonos tierra ni fondos desordenados.",
    "Nunca caras de invitados sin su permiso. Sin personas generadas en primer plano: como mucho manos.",
    "Nunca logos inventados o redibujados por la IA. El logo y el texto se ponen después con las plantillas: post producto, post frase, post evento, post testimonio, historia encuesta, historia reserva, historia menú.",
    "LinkedIn en 1200x1200 y 1200x627."
  ]
}$json$::jsonb
);

select asignar_modelo('director',        'kimi-k3.1-pro',       'glm-5.3',             0.2);
select asignar_modelo('investigador',    'deepseek-v4.1-flash', 'minimax-m3',          0.3);
select asignar_modelo('estratega',       'glm-5.3',             'kimi-k3',             0.3);
select asignar_modelo('copywriter',      'claude-haiku-5.5',    'qwen4-max',           0.8);
select asignar_modelo('director_arte',   'gemini-4-argon',      'glm-5.3',             0.7);
select asignar_modelo('productor_video', 'minimax-m3',          'glm-5.3',             0.7);
select asignar_modelo('productor_audio', 'claude-haiku-5.5',    'gpt-6-luna',          0.6);
select asignar_modelo('editor_video',    'glm-5.3',             'kimi-k3',             0.2);
select asignar_modelo('community',       'gpt-6-luna',          'claude-haiku-5.5',    0.5);
select asignar_modelo('analista',        'glm-5.3',             'deepseek-v4.1-flash', 0.1);
