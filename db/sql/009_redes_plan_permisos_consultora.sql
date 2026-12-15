-- 009_redes_plan_permisos_consultora.sql · solo en la base consultora. Permisos de 009_redes_plan.sql.
-- El panel guarda las redes elegidas al crear la ejecución (ya tiene insert); el worker, las sugeridas.
grant execute on function redes_sugeridas(timestamptz) to panel_consultora, worker_consultora;
