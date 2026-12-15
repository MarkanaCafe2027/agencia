-- 015_tendencias_permisos_consultora.sql · solo en la base consultora. Permisos de 015_tendencias.sql.
-- El worker reemplaza las tendencias de la semana al volver a correr; el panel marca lo que ajustas a mano.
grant delete on tendencias to worker_consultora;
grant update (ajustada) on tendencias to panel_consultora;
