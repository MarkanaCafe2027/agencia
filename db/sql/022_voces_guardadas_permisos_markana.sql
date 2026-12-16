-- 022_voces_guardadas_permisos_markana.sql · solo en la base markana. D170.
-- El panel administra «Mis voces»; el worker solo las lee.
grant select, insert, update, delete on voces_guardadas to panel_markana;
grant select on voces_guardadas to worker_markana;
