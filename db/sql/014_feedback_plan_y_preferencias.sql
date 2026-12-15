-- 014_feedback_plan_y_preferencias.sql · F3d (HU-14 y HU-15, D144). Corre en las dos bases.
-- 1. Comentar el plan completo: las piezas que el dueño excluyó de rehacer.
-- 2. Preferencias aprendidas: de qué comentarios sale cada regla (enlaces en Ajustes › Preferencias).

alter table feedback add column excluir uuid[] not null default '{}';

alter table preferencias_marca
  add column feedback_ids uuid[] not null default '{}',
  add constraint preferencias_regla_largo check (length(btrim(regla)) between 5 and 200);

-- Una regla no se repite (sin distinguir mayúsculas).
create unique index preferencias_regla_unica on preferencias_marca (lower(btrim(regla)));
