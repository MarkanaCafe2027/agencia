-- 007_montaje.sql · E3b (HU-23 y HU-31). Rehacer partes del video y muestras de voz en caché.
-- Corre en las dos bases; los permisos van en 007_montaje_permisos_<marca>.sql (D134).

-- ── 1. Rehacer: «Otra voz», «Otra música» y «Volver a montar» ──
alter table montajes add column origen text not null default 'plan'
  check (origen in ('plan','otra_voz','otra_musica','volver_a_montar'));
alter table ejecuciones drop constraint ejecuciones_tipo_check;
alter table ejecuciones add constraint ejecuciones_tipo_check
  check (tipo in ('plan_semanal','metricas','respuestas','pieza_foto','montaje'));

-- ── 2. Muestras de voz (HU-31): cuentan en el gasto de voz, sin pieza ──
alter table medios_generados alter column pieza_id drop not null;
alter table medios_generados add constraint medios_generados_pieza_o_muestra
  check (pieza_id is not null or tipo = 'voz');

-- La muestra vigente de cada voz. `muestra_firma` resume proveedor, voz, estilo y frase: si
-- algo cambia, la muestra guardada ya no vale y se genera otra.
alter table voces
  add column muestra_firma text,
  add column muestra_archivo text,
  add column muestra_estado text check (muestra_estado in ('generando','ok','error')),
  add column muestra_error text,
  add column muestra_pedida_en timestamptz;
