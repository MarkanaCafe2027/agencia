-- 013_alternativas.sql · F3c (HU-12 y HU-13, D143). Corre en las dos bases; los permisos van en
-- 013_alternativas_permisos_<marca>.sql.
-- Una pieza y sus alternativas forman una cadena (pieza_padre_id, 011). Estas columnas dicen cuál
-- se ve, qué cambió y de dónde salen los medios que no se regeneraron.

alter table piezas
  -- La versión que se ve en Semana, Inicio y Aprobar todo. Las alternativas llegan con false hasta
  -- que eliges una; al elegir, la elegida pasa a true y las demás de la ronda a false.
  add column vigente boolean not null default true,
  -- Una frase de qué cambió frente a la original (la entrega el Director en modo rehacer).
  add column cambio text,
  -- Cuando lo no marcado se copia (mismos archivos, sin regenerar): la pieza dueña de las imágenes
  -- y el montaje que esta reusa. Null = los medios son suyos.
  add column medios_de uuid references piezas(id);

create index piezas_padre_idx on piezas (pieza_padre_id) where pieza_padre_id is not null;
create index feedback_pieza_idx on feedback (pieza_id) where pieza_id is not null;
