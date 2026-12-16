-- 022_voces_guardadas_permisos_consultora.sql · solo en la base consultora. D170.
-- El panel administra «Mis voces»; el worker solo las lee.
grant select, insert, update, delete on voces_guardadas to panel_consultora;
grant select on voces_guardadas to worker_consultora;
