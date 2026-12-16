-- 023_menu_y_cafetera_markana.sql · solo en la base markana. D171.
-- Decisión del dueño (16 de diciembre): por ahora Markana solo ofrece seis bebidas de café, sin
-- frappés ni bebidas para niños, y la cafetera del carrito es una Rocket Espresso Giotto FAST.
-- Manda sobre el libro de marca. Solo cambia lo que sigue como en 003, para no pisar lo que el
-- dueño ya haya editado en Ajustes › Marca. Precios: siguen pendientes (null).

update marca
   set productos = $json$[
  {"nombre": "Espresso doble", "para": "caliente", "precio": null},
  {"nombre": "Americano", "para": "caliente", "precio": null},
  {"nombre": "Cappuccino", "para": "caliente", "precio": null},
  {"nombre": "Latte", "para": "caliente", "precio": null},
  {"nombre": "Iced caramel latte", "para": "helado", "precio": null},
  {"nombre": "Iced moka latte", "para": "helado", "precio": null}
]$json$::jsonb
 where slug = 'markana' and productos::text like '%Frapp%';

update marca
   set propuesta = 'Coffee cart en Lima que lleva café de especialidad hecho al momento a eventos: cumpleaños, baby showers, bautizos, reuniones en casa y eventos de empresa. Ofrece espresso doble, americano, cappuccino, latte, iced caramel latte e iced moka latte, preparados en una cafetera Rocket Espresso Giotto FAST. No tiene local fijo ni horario del día. Un buen café donde estés.'
 where slug = 'markana' and propuesta like 'Coffee cart en Lima que lleva cafés y frappés%';

-- La regla de la cafetera para el Director de arte ({{reglas_imagen}}), una sola vez.
update marca
   set reglas = jsonb_set(
         reglas, '{imagen}',
         coalesce(reglas->'imagen', '[]'::jsonb)
           || '["La cafetera del carrito es una Rocket Espresso Giotto FAST, de acero inoxidable pulido; nunca otra marca ni modelo. Si aparece, debe verse como en la foto de referencia de la cafetera."]'::jsonb)
 where slug = 'markana' and not coalesce(reglas->'imagen', '[]'::jsonb)::text like '%Giotto%';
