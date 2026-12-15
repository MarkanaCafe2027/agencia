-- 007_montaje_permisos_consultora.sql · solo en la base consultora. Permisos de 007_montaje.sql.
-- El panel ya puede cambiar voces (006); el worker solo escribe el resultado de la muestra.
grant update (muestra_archivo, muestra_estado, muestra_error) on voces to worker_consultora;
