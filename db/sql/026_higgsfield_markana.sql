-- 026_higgsfield_markana.sql · solo en la base markana. D175.
-- Decisión del dueño: si Kling 4.0 Flash falla, el respaldo es Seedance 2.0 en Higgsfield (otra
-- empresa y el más barato). Kling 3.0 Turbo (Higgsfield) y Kling 4.0 quedan para elegir en
-- Ajustes › Medios. No toca el interruptor ni el límite.

update medios_config
   set respaldo_id = (select id from proveedores_medios where clave = 'higgsfield_seedance')
 where tipo = 'video';
