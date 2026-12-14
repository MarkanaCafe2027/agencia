-- Referencias del libro de marca de Markana Café (Figma g9NFf0yzmwERBWEDKtWcGh, nodo 147:632)
-- Exportado el 2026-12-14. Ejecutar en la base markana después de 005_medios.sql.
-- Cada archivo va en el bucket de la marca bajo marca/, con la misma carpeta que en el zip.

insert into referencias_marca (nombre, categoria, origen, archivo, figma_node_id) values
  ('logo círculo verde (principal)',        'logo',     'libro_marca', 'marca/logos/logo_circulo_verde_principal.png',   '148:18714'),
  ('logo círculo blanco (alternativo)',     'logo',     'libro_marca', 'marca/logos/logo_circulo_blanco_alternativo.png','148:23514'),
  ('logo círculo vertical verde',           'logo',     'libro_marca', 'marca/logos/logo_circulo_vertical_verde.png',   '148:20184'),
  ('logo horizontal negro',                 'logo',     'libro_marca', 'marca/logos/logo_horizontal_negro.png',         '148:18749'),
  ('logo horizontal blanco',                'logo',     'libro_marca', 'marca/logos/logo_horizontal_blanco.png',        '148:18749'),
  ('logo horizontal verde',                 'logo',     'libro_marca', 'marca/logos/logo_horizontal_verde.png',         '148:18749'),
  ('logo vertical negro',                   'logo',     'libro_marca', 'marca/logos/logo_vertical_negro.png',           '148:20219'),
  ('logo vertical blanco',                  'logo',     'libro_marca', 'marca/logos/logo_vertical_blanco.png',          '148:20219'),
  ('logo vertical verde',                   'logo',     'libro_marca', 'marca/logos/logo_vertical_verde.png',           '148:20219'),
  ('isotipo negro',                         'logo',     'libro_marca', 'marca/logos/isotipo_negro.png',                 '148:21333'),
  ('isotipo blanco',                        'logo',     'libro_marca', 'marca/logos/isotipo_blanco.png',                '148:21333'),
  ('isotipo verde',                         'logo',     'libro_marca', 'marca/logos/isotipo_verde.png',                 '148:21333'),
  ('vaso de papel 8-12 oz, logo principal', 'producto', 'libro_marca', 'marca/referencias/vaso_papel_8-12oz.png',                   '148:56459'),
  ('vaso frío 12-16 oz, faja blanca',       'producto', 'libro_marca', 'marca/referencias/vaso_frio_12-16oz.png',                   '148:57124'),
  ('vaso para niños, faja e isotipo',       'producto', 'libro_marca', 'marca/referencias/vaso_ninos.png',                          '148:57975'),
  ('carrito de frente con sombrilla',       'producto', 'libro_marca', 'marca/referencias/carrito_frente.png',                      '148:54248'),
  ('estilo: bebidas en evento de jardín',   'foto',     'libro_marca', 'marca/referencias/foto_estilo_evento_jardin.png',           '148:41473'),
  ('estilo: mesa de lino desde arriba',     'foto',     'libro_marca', 'marca/referencias/foto_estilo_mesa_lino.png',               '148:41482'),
  ('estilo: brindis con tres vasos',        'foto',     'libro_marca', 'marca/referencias/foto_estilo_brindis.png',                 '148:41491'),
  ('patrón de íconos sobre verde',          'patron',   'libro_marca', 'marca/patrones/patron_iconos_verde.png',        '148:36995'),
  ('patrón de íconos sobre celeste',        'patron',   'libro_marca', 'marca/patrones/patron_iconos_celeste.png',      '148:37068'),
  ('logo horizontal verde menta',           'logo',     'libro_marca', 'marca/logos/logo_horizontal_menta.png',                   '148:18749'),
  ('logo vertical verde menta',             'logo',     'libro_marca', 'marca/logos/logo_vertical_menta.png',                     '148:20219'),
  ('isotipo verde menta',                   'logo',     'libro_marca', 'marca/logos/isotipo_menta.png',                           '148:21333');
