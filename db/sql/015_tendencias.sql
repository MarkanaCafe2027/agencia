-- 015_tendencias.sql · F4 (HU-18, Paso 9.2, D145). Corre en las dos bases.
-- 1. El estado de cada fuente en la corrida de tendencias (Semana › Tendencias muestra ok o falló).
-- 2. Lo que apagas o enciendes a mano se respeta si vuelves a actualizar.
-- 3. Un tema no se repite en la misma semana y fuente.

alter table ejecuciones add column fuentes jsonb;

alter table tendencias add column ajustada boolean not null default false;

create unique index tendencias_tema_unico on tendencias (semana, fuente, lower(btrim(tema)));
