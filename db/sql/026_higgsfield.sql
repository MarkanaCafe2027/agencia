-- 026_higgsfield.sql · en las dos bases. D175.
-- Higgsfield (api.higgsfield.ai) como respaldo de video de Kling, con otra empresa: Seedance 2.0 y
-- Kling 3.0 Turbo animan la foto de la escena, en 720p. El modelo es el endpoint; tras «:» puede ir
-- la resolución (bytedance/seedance-2.0/image-to-video:1080p).
-- Costo por segundo según open.higgsfield.ai/pricing (diciembre de 2026): Seedance 2.0 US$0,080 y
-- Kling 3.0 Turbo US$0,105. Se confirma con POST /estimate/<modelo> en la primera pieza real.
-- La clave (Key ID y Secret, «ID:SECRET») va en el secreto <base>-higgsfield-key (07_secretos.sh).

insert into proveedores_medios (clave, nombre, tipo, modelo, secreto, costo_unidad_usd) values
  ('higgsfield_seedance', 'Seedance 2.0 (Higgsfield)', 'video', 'bytedance/seedance-2.0/image-to-video', current_database() || '-higgsfield-key', 0.080),
  ('higgsfield_kling3', 'Kling 3.0 Turbo (Higgsfield)', 'video', 'kling-video/v3.0-turbo/image-to-video', current_database() || '-higgsfield-key', 0.105)
on conflict (clave) do nothing;
