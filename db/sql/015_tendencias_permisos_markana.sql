-- 015_tendencias_permisos_markana.sql · solo en la base markana. Permisos de 015_tendencias.sql.
-- El worker reemplaza las tendencias de la semana al volver a correr; el panel marca lo que ajustas a mano.
grant delete on tendencias to worker_markana;
grant update (ajustada) on tendencias to panel_markana;
