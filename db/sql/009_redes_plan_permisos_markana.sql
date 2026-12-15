-- 009_redes_plan_permisos_markana.sql · solo en la base markana. Permisos de 009_redes_plan.sql.
-- El panel guarda las redes elegidas al crear la ejecución (ya tiene insert); el worker, las sugeridas.
grant execute on function redes_sugeridas(timestamptz) to panel_markana, worker_markana;
