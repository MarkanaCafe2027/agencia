-- 006_audio_permisos_markana.sql · solo en la base markana. Permisos de las tablas de 006_audio.sql.

grant select on voces, montajes to worker_markana, panel_markana;
grant insert, update on montajes to worker_markana;
-- Panel: Ajustes › Voces (HU-31)
grant insert, update on voces to panel_markana;
grant execute on function usar_voz(text, text, text) to panel_markana;
