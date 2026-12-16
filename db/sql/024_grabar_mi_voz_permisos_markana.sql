-- 024_grabar_mi_voz_permisos_markana.sql · solo en la base markana. D172.
-- El panel guarda y borra las grabaciones; el worker las lee para montar el video.
-- marca.voces_propias ya entra en los permisos de la tabla marca (004).
grant select, insert, update, delete on grabaciones_voz to panel_markana;
grant select on grabaciones_voz to worker_markana;
