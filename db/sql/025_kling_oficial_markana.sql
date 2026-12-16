-- 025_kling_oficial_markana.sql · solo en la base markana. D173.
-- Decisión del dueño: el video de Markana sale con Kling 4.0 Flash y, si falla, con Kling 4.0.
-- No toca el interruptor ni el límite: se encienden en Ajustes › Medios.

update medios_config
   set proveedor_id = (select id from proveedores_medios where clave = 'kling_4_flash'),
       respaldo_id = (select id from proveedores_medios where clave = 'kling_4')
 where tipo = 'video';
