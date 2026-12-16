-- 024_grabar_mi_voz.sql · en las dos bases. D172.
-- «Grabar mi voz»: el dueño graba (o sube) cada línea del guion de un video y el editor la monta
-- en lugar de la voz hecha con IA. «Grabo yo las voces» (Ajustes › Voces) hace que el plan no
-- genere voces con IA: el video sale con música y el aviso de que falta grabar. Los permisos van
-- en 024_grabar_mi_voz_permisos_<marca>.sql.

alter table marca add column if not exists voces_propias boolean not null default false;

-- Una grabación por línea del guion (la línea es su posición en el guion, desde 0).
create table if not exists grabaciones_voz (
  id uuid primary key default gen_random_uuid(),
  pieza_id uuid not null references piezas(id) on delete cascade,
  linea int not null check (linea between 0 and 49),
  texto text not null,                       -- lo que decía la línea al grabarla
  archivo text not null,                     -- grabaciones/<pieza>/<linea>-<id>.<ext>
  tipo text not null,                        -- audio/webm, audio/mp4, audio/mpeg, audio/wav...
  bytes int not null check (bytes > 0),
  creada_en timestamptz not null default now(),
  constraint grabaciones_voz_linea_unica unique (pieza_id, linea)
);

-- El montaje con la voz del dueño es un origen nuevo.
alter table montajes drop constraint if exists montajes_origen_check;
alter table montajes add constraint montajes_origen_check
  check (origen in ('plan','otra_voz','otra_musica','volver_a_montar','mi_voz'));
