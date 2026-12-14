-- 004_permisos_consultora.sql · solo en la base consultora. Paso 3 del plan.

-- Nadie de la otra marca puede conectarse a esta base
revoke connect on database consultora from public;
grant connect on database consultora to worker_consultora, panel_consultora;

revoke all on schema public from public;
grant usage on schema public to worker_consultora, panel_consultora;

-- Worker: lee configuración y escribe ejecuciones, pasos y piezas
grant select on all tables in schema public to worker_consultora;
grant insert, update on ejecuciones, pasos_ejecucion, piezas, metricas, skill_versiones
  to worker_consultora;

-- Panel: lee todo y edita solo lo que tú cambias desde la pantalla
grant select on all tables in schema public to panel_consultora;
grant update on marca, agente_config, piezas, cuentas_sociales to panel_consultora;
grant insert on aprobaciones, agente_config to panel_consultora;
-- Generar plan ahora (HU-05): el panel crea la ejecución y se la pasa al worker (D44).
grant insert, update (estado, terminada_en) on ejecuciones to panel_consultora;
grant execute on function asignar_modelo(text, text, text, numeric) to panel_consultora;

-- Avisos: el worker y el panel los crean; el panel los marca como leídos
grant insert on avisos to worker_consultora, panel_consultora;
grant update (leido) on avisos to panel_consultora;
