-- 027_higgsfield_modelos.sql · en las dos bases. D178.
-- Dos modelos más de Higgsfield para elegir en Ajustes › Medios: Wan 3.0 (720p) y Kling 3.0 4K.
-- Costo por segundo en la resolución que pide la app, según la página de cada modelo en
-- open.higgsfield.ai (23 de diciembre de 2026). Corrige los de 026, que eran de otra resolución:
-- Seedance 2.0 en 720p cuesta US$0,1735 (0,080 era 480p) y Kling 3.0 Turbo en 720p, US$0,0839
-- (0,105 era 1080p). Solo se corrigen si siguen con el valor de 026.

insert into proveedores_medios (clave, nombre, tipo, modelo, secreto, costo_unidad_usd) values
  ('higgsfield_wan3', 'Wan 3.0 (Higgsfield)', 'video', 'alibaba/wan-3.0/image-to-video', current_database() || '-higgsfield-key', 0.0750),
  ('higgsfield_kling3_4k', 'Kling 3.0 4K (Higgsfield)', 'video', 'kling-video/v3.0/4k/image-to-video', current_database() || '-higgsfield-key', 0.3151)
on conflict (clave) do nothing;

update proveedores_medios set costo_unidad_usd = 0.1735 where clave = 'higgsfield_seedance' and costo_unidad_usd = 0.080;
update proveedores_medios set costo_unidad_usd = 0.0839 where clave = 'higgsfield_kling3' and costo_unidad_usd = 0.105;
