-- 005_medios_permisos_consultora.sql · solo en la base consultora. Permisos de las tablas de 005_medios.sql.
-- (004 dio select sobre las tablas que existían entonces; las nuevas necesitan el suyo.)

grant select on referencias_marca, reglas_estilo, proveedores_medios, medios_config, medios_generados
  to worker_consultora, panel_consultora;

-- Worker: registra lo que genera
grant insert, update on medios_generados to worker_consultora;

-- Panel: Ajustes › Medios (HU-29), Ajustes › Estilo (HU-30) y Biblioteca (HU-20 y HU-22)
grant update on medios_config to panel_consultora;
grant execute on function usar_proveedor(text, text, boolean) to panel_consultora;
grant insert, update, delete on reglas_estilo to panel_consultora;
grant insert, update on referencias_marca to panel_consultora;
