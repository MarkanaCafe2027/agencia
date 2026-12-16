-- 025_kling_oficial.sql · en las dos bases. D173.
-- Kling por su API oficial (kling.ai/dev/api-key): la clave va tal cual como Bearer, sin FAL.
-- Kling 4.0 Flash (720p, de 3 a 20 s) y Kling 4.0 (1080p, de 3 a 30 s) animan la foto de la escena.
-- El modelo va en la ruta del pedido; tras «:» puede ir la resolución (kling-4.0:720p).
-- Costo por segundo según la lista de precios de Kling (diciembre de 2026): Flash 720p US$0,094;
-- 4.0 1080p US$0,235. Si se cambia la resolución de 4.0, se cambia también su costo.
-- La clave va en el secreto <base>-kling-key (07_secretos.sh), montado como <BASE>_KLING_KEY.
-- kling_video (por FAL) queda como estaba.

insert into proveedores_medios (clave, nombre, tipo, modelo, secreto, costo_unidad_usd) values
  ('kling_4_flash', 'Kling 4.0 Flash', 'video', 'kling-4.0-flash', current_database() || '-kling-key', 0.094),
  ('kling_4', 'Kling 4.0 (1080p)', 'video', 'kling-4.0:1080p', current_database() || '-kling-key', 0.235)
on conflict (clave) do nothing;
