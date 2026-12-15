-- 005_medios.sql · en las dos bases. Paso 8 del plan (E2a).
-- Reglas de estilo editables, referencias de marca, proveedores de medios, el interruptor por
-- tipo y lo generado. referencias_marca va primero porque piezas la referencia (corrección 4).
-- Los permisos van en 005_medios_permisos_<marca>.sql.

-- ── Referencias de marca: libro de marca (markana_marca/referencias_marca.sql) y fotos subidas ──
create table referencias_marca (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,                       -- 'vaso 8 oz', 'logo principal'
  categoria text not null
    check (categoria in ('producto','logo','empaque','patron','ambiente','foto')),
  origen text not null default 'libro_marca' check (origen in ('libro_marca','subida')),
  archivo text not null,                      -- ruta en el bucket: marca/..., subidas/AAAA/MM/...
  figma_node_id text,                         -- de qué parte del libro salió
  -- Biblioteca (HU-20 y HU-22, D101): miniatura de 400 px, nota del dueño y fecha.
  miniatura text, nota text,
  creada_en timestamptz not null default now(),
  activa boolean not null default true        -- false = archivada: no se ofrece a los agentes
);

-- ── Reglas de estilo (Ajustes › Estilo, HU-30). Valores iniciales de CLAUDE.md, D100 ──
create table reglas_estilo (
  id uuid primary key default gen_random_uuid(),
  tipo text not null
    check (tipo in ('frase_prohibida','max_emojis','max_hashtags','max_exclamaciones')),
  valor text not null,
  activa boolean not null default true
);

insert into reglas_estilo (tipo, valor) values
  ('max_emojis', '2'), ('max_hashtags', '3'), ('max_exclamaciones', '1'),
  ('frase_prohibida', 'descubre'), ('frase_prohibida', 'sumérgete'),
  ('frase_prohibida', 'en el mundo de'), ('frase_prohibida', 'eleva tu experiencia'),
  ('frase_prohibida', 'no es solo un'), ('frase_prohibida', 'estimado cliente'),
  ('frase_prohibida', 'súper promo');

-- ── Proveedores de medios y el interruptor ──
create table proveedores_medios (
  id uuid primary key default gen_random_uuid(),
  clave text not null unique,       -- 'vertex_imagen', 'vertex_veo', 'flux', 'kling_imagen', 'kling_video', 'runway', 'simulado_*'
  nombre text not null,
  tipo text not null check (tipo in ('imagen','video')),
  modelo text not null,             -- ID del modelo en ese proveedor
  secreto text,                     -- nombre del secreto en Secret Manager (null = Vertex usa la cuenta de servicio)
  costo_unidad_usd numeric(8,4),    -- por imagen o por segundo
  activo boolean not null default true
);

-- Una fila por tipo de contenido
create table medios_config (
  tipo text primary key check (tipo in ('imagen','video')),
  proveedor_id uuid not null references proveedores_medios(id),
  respaldo_id uuid references proveedores_medios(id),
  habilitado boolean not null default false,       -- apagado = solo se entregan prompts
  limite_mensual_usd numeric(8,2) not null default 10 check (limite_mensual_usd >= 0),
  check (respaldo_id is null or respaldo_id <> proveedor_id)
);

create table medios_generados (
  id uuid primary key default gen_random_uuid(),
  pieza_id uuid not null references piezas(id),
  proveedor_id uuid not null references proveedores_medios(id),
  tipo text not null check (tipo in ('imagen','video')),
  prompt text not null,
  archivo text,                     -- ruta en el bucket de la marca
  formato text,                     -- '4:5', '9:16' o '1:1'
  segundos int, costo_usd numeric(8,4),
  referencias uuid[],
  estado text not null default 'generando' check (estado in ('generando','ok','error')),
  error text,
  creado_en timestamptz not null default now()
);
create index medios_generados_mes on medios_generados (tipo, creado_en);
create index medios_generados_pieza on medios_generados (pieza_id);

-- Secretos con el prefijo de la base: markana-flux-key en markana, consultora-flux-key en consultora.
-- Los MODELO_* se reemplazan por los IDs vigentes el día que se configura cada proveedor (13.7).
insert into proveedores_medios (clave, nombre, tipo, modelo, secreto, costo_unidad_usd) values
  ('vertex_imagen', 'Vertex AI Imagen', 'imagen', 'MODELO_IMAGEN_VERTEX', null, null),
  ('vertex_veo', 'Vertex AI Veo', 'video', 'MODELO_VEO_VERTEX', null, null),
  ('flux', 'FLUX (Black Forest Labs)', 'imagen', 'MODELO_FLUX', current_database() || '-flux-key', 0.014),
  ('kling_imagen', 'Kling Image', 'imagen', 'MODELO_KLING_IMAGEN', current_database() || '-fal-key', 0.063),
  ('kling_video', 'Kling video (FAL)', 'video', 'MODELO_KLING_VIDEO', current_database() || '-fal-key', 0.112),
  ('runway', 'Runway', 'video', 'MODELO_RUNWAY', current_database() || '-runway-key', null),
  -- Proveedor de prueba de 8.1 (MEDIOS_MODO=simulado, D102): sin costo y solo en local.
  ('simulado_imagen', 'Simulado (local)', 'imagen', 'simulado', null, 0),
  ('simulado_video', 'Simulado (local)', 'video', 'simulado', null, 0);

-- Arranque: Vertex para todo, apagado hasta probarlo
insert into medios_config (tipo, proveedor_id, habilitado)
select 'imagen', id, false from proveedores_medios where clave = 'vertex_imagen';
insert into medios_config (tipo, proveedor_id, habilitado)
select 'video', id, false from proveedores_medios where clave = 'vertex_veo';

-- Mover el interruptor: una línea. Falla si la clave no existe o es de otro tipo.
create or replace function usar_proveedor(p_tipo text, p_clave text, p_habilitado boolean default true)
returns void language plpgsql as $$
declare v_id uuid;
begin
  select id into v_id from proveedores_medios where clave = p_clave and tipo = p_tipo and activo;
  if v_id is null then
    raise exception 'No hay un proveedor activo de % con la clave %', p_tipo, p_clave;
  end if;
  update medios_config
     set proveedor_id = v_id,
         respaldo_id = case when respaldo_id = v_id then null else respaldo_id end,
         habilitado = p_habilitado
   where tipo = p_tipo;
end;
$$;

-- ── Piezas: de dónde sale el medio (corrección 3) y alerta de medios (D103) ──
alter table piezas
  add column modo_fuente text not null default 'libro_marca'
    check (modo_fuente in ('libro_marca','foto_subida','foto_tal_cual')),
  add column foto_base uuid references referencias_marca(id),
  add column referencias uuid[],
  add column alerta text;

-- ── Biblioteca (E2d, HU-20 a HU-22) ──
-- Pieza con una foto tal cual (HU-21): la crea el worker con la tarea pieza_foto y avisa.
alter table ejecuciones drop constraint ejecuciones_tipo_check;
alter table ejecuciones add constraint ejecuciones_tipo_check
  check (tipo in ('plan_semanal','metricas','respuestas','pieza_foto'));
alter table avisos drop constraint avisos_tipo_check;
alter table avisos add constraint avisos_tipo_check
  check (tipo in ('plan_listo','alternativas_listas','paquete_hora','error','limite_gasto','pieza_lista'));
-- Cuadrícula de a 40, la más nueva primero (HU-22 CA3: 500 elementos en menos de 1.5 s).
create index referencias_marca_lista on referencias_marca (origen, creada_en desc);
create index medios_generados_lista on medios_generados (estado, creado_en desc);
create index piezas_foto_base on piezas (foto_base);
