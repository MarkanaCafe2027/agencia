-- 018_plan_por_piezas.sql · J1 (D161). Corre en las dos bases.
-- El Director entrega solo el esqueleto del plan y el worker arma cada pieza con los especialistas.
-- 1. ejecuciones.esqueleto: el esqueleto validado, para reanudar sin volver a pagar al Director.
-- 2. piezas.orden_plan: el número de la pieza dentro del esqueleto (1 a 10). Si Cloud Run reintenta
--    el plan, el worker salta las piezas que ya se guardaron. El índice único evita duplicarlas.

alter table ejecuciones add column esqueleto jsonb;

alter table piezas
  add column orden_plan int check (orden_plan between 1 and 10);

create unique index piezas_orden_plan_unica on piezas (ejecucion_id, orden_plan) where orden_plan is not null;
