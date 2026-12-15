-- 010_montaje_tiempo.sql · E4 (D140). Cuándo terminó cada montaje, para medir el «Listo cuando»
-- de la Fase E (un reel se arma en menos de 5 minutos). Corre en las dos bases; el worker ya puede
-- cambiar montajes (006).
alter table montajes add column terminado_en timestamptz;
