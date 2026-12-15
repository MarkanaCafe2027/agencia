-- 006_audio_permisos_consultora.sql · solo en la base consultora. Permisos de las tablas de 006_audio.sql.

grant select on voces, montajes to worker_consultora, panel_consultora;
grant insert, update on montajes to worker_consultora;
-- Panel: Ajustes › Voces (HU-31)
grant insert, update on voces to panel_consultora;
grant execute on function usar_voz(text, text, text) to panel_consultora;
