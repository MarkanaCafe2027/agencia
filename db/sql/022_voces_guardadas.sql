-- 022_voces_guardadas.sql · en las dos bases. D170.
-- «Mis voces»: los IDs de voz de los proveedores (sobre todo ElevenLabs, que usa códigos como
-- 2mx3Z5l1ddYI8j80m20D) guardados con un nombre que entiende el dueño. Ajustes › Voces muestra
-- el nombre y nunca el ID. Cada papel (narradora, barista, cliente) sigue guardando su voz en
-- voces.voz_id; el nombre sale de aquí. Los permisos van en 022_voces_guardadas_permisos_*.

create table if not exists voces_guardadas (
  id uuid primary key default gen_random_uuid(),
  proveedor_id uuid not null references proveedores_medios(id),
  voz_id text not null check (char_length(voz_id) between 1 and 100),
  nombre text not null check (char_length(nombre) between 1 and 80),
  nota text check (nota is null or char_length(nota) <= 200),
  creada_en timestamptz not null default now(),
  constraint voces_guardadas_voz_unica unique (proveedor_id, voz_id)
);

-- El nombre no se repite, sin importar mayúsculas.
create unique index if not exists voces_guardadas_nombre_unico on voces_guardadas (lower(nombre));
