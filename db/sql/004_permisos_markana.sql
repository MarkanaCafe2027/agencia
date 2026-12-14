-- 004_permisos_markana.sql · solo en la base markana. Paso 3 del plan.

-- Nadie de la otra marca puede conectarse a esta base
revoke connect on database markana from public;
grant connect on database markana to worker_markana, panel_markana;

revoke all on schema public from public;
grant usage on schema public to worker_markana, panel_markana;

-- Worker: lee configuración y escribe ejecuciones, pasos y piezas
grant select on all tables in schema public to worker_markana;
grant insert, update on ejecuciones, pasos_ejecucion, piezas, metricas, skill_versiones
  to worker_markana;

-- Panel: lee todo y edita solo lo que tú cambias desde la pantalla
grant select on all tables in schema public to panel_markana;
grant update on marca, agente_config, piezas, cuentas_sociales to panel_markana;
grant insert on aprobaciones, agente_config to panel_markana;
-- Generar plan ahora (HU-05): el panel crea la ejecución y se la pasa al worker (D44).
grant insert, update (estado, terminada_en) on ejecuciones to panel_markana;
grant execute on function asignar_modelo(text, text, text, numeric) to panel_markana;

-- Avisos: el worker y el panel los crean; el panel los marca como leídos
grant insert on avisos to worker_markana, panel_markana;
grant update (leido) on avisos to panel_markana;
