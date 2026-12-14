-- 001_esquema.sql · igual en las dos bases (markana y consultora). Paso 3 del plan.
-- Cambios sobre el plan original (CLAUDE.md):
--   * modelos_ia lleva ruta_api y tipo_api.
--   * cuentas_sociales.red admite 'linkedin'.

create extension if not exists pgcrypto;

create table marca (
  id int primary key default 1 check (id = 1),   -- una sola fila
  slug text not null, nombre text not null, color_hex text not null,
  zona_horaria text not null default 'America/Lima',
  figma_file_key text, figma_node_id text,
  propuesta text, publico text, tono text,
  colores jsonb, tipografias jsonb, productos jsonb, reglas jsonb,
  actualizada_en timestamptz not null default now()
);

create table modelos_ia (
  id uuid primary key default gen_random_uuid(),
  model_id text not null unique,                 -- ID exacto de OpenCode Go
  nombre text not null,
  acepta_imagenes boolean not null default false,
  entrena_con_datos boolean not null default false,
  precio_in_usd_mtok numeric(8,3), precio_out_usd_mtok numeric(8,3),
  ruta_api text,                                 -- ruta del modelo dentro de /inference/go, según el catálogo
  tipo_api text not null default 'openai' check (tipo_api in ('openai','anthropic')),
  activo boolean not null default true,
  check (not (activo and entrena_con_datos))
);

create table agentes (
  id uuid primary key default gen_random_uuid(),
  clave text not null unique, nombre text not null,
  rol text not null check (rol in ('orquestador','especialista'))
);

create table skill_versiones (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid not null references agentes(id),
  version int not null, contenido text not null,
  activa boolean not null default true,
  creada_en timestamptz not null default now(),
  unique (agente_id, version)
);

create table agente_config (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid not null unique references agentes(id),
  modelo_id uuid not null references modelos_ia(id),
  modelo_respaldo_id uuid references modelos_ia(id),
  temperatura numeric(3,2) not null default 0.5 check (temperatura between 0 and 2),
  max_tokens_salida int not null default 4000,
  skill_version_id uuid references skill_versiones(id),
  instrucciones_extra text,
  activo boolean not null default true,
  actualizado_en timestamptz not null default now(),
  check (modelo_respaldo_id is null or modelo_respaldo_id <> modelo_id)
);

create table cuentas_sociales (
  id uuid primary key default gen_random_uuid(),
  red text not null check (red in
    ('instagram','facebook','tiktok','whatsapp','google_business','web','linkedin')),
  handle text not null,
  secreto text,                                  -- nombre del secreto en Secret Manager
  id_cuenta text,                                -- id de Meta: usuario de Instagram o página de Facebook (D72)
  publica_auto boolean not null default false,
  activa boolean not null default true
);

create table ejecuciones (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('plan_semanal','metricas','respuestas')),
  estado text not null default 'en_curso' check (estado in ('en_curso','ok','error')),
  iniciada_en timestamptz not null default now(), terminada_en timestamptz
);

create table pasos_ejecucion (
  id uuid primary key default gen_random_uuid(),
  ejecucion_id uuid not null references ejecuciones(id),
  agente_id uuid not null references agentes(id),
  modelo_id uuid not null references modelos_ia(id),
  uso_respaldo boolean not null default false,
  estado text not null default 'pensando' check (estado in ('pensando','ok','error')),
  entrada text, salida text,
  tokens_entrada int, tokens_salida int, costo_usd numeric(10,5), duracion_ms int,
  error text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table piezas (
  id uuid primary key default gen_random_uuid(),
  ejecucion_id uuid references ejecuciones(id),
  cuenta_social_id uuid not null references cuentas_sociales(id),
  formato text not null, idea text, texto text, prompt_imagen text, guion_video text,
  archivo text,                                  -- ruta en el bucket de la marca
  estado text not null default 'borrador'
    check (estado in ('borrador','aprobada','publicada','descartada','error')),
  programada_para timestamptz, publicada_en timestamptz, id_externo text,
  -- Publicación (Paso 7, D72): enlace de la publicación, mensaje del último error, si se hizo
  -- con IA, si va como paquete manual aunque la red publique sola, y cuándo se avisó el paquete.
  enlace text, error text,
  etiqueta_ia boolean not null default false,
  manual boolean not null default false,
  aviso_paquete_en timestamptz,
  creada_en timestamptz not null default now()
);

create table aprobaciones (
  id uuid primary key default gen_random_uuid(),
  pieza_id uuid not null references piezas(id),
  accion text not null check (accion in ('aprobar','editar','rechazar','pedir_version',
                                        'descartar','recuperar','volver_a_borrador',
                                        'reintentar','a_paquete','publicada_manual')),
  comentario text, creada_en timestamptz not null default now()
);

create table metricas (
  id uuid primary key default gen_random_uuid(),
  pieza_id uuid not null references piezas(id),
  fecha date not null,
  alcance int, reproducciones int, guardados int, compartidos int,
  comentarios int, clics int, mensajes int,
  unique (pieza_id, fecha)
);

-- Avisos que muestra la campana del panel (reemplaza a cualquier bot de mensajería)
create table avisos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in
    ('plan_listo','alternativas_listas','paquete_hora','error','limite_gasto')),
  mensaje text not null,
  enlace text,                                   -- ruta del panel que abre el aviso
  leido boolean not null default false,
  creado_en timestamptz not null default now()
);

create view v_config_agentes as
select a.id as agente_id, a.clave as agente, a.rol,
       mp.id as modelo_uuid, mp.model_id as modelo,
       mr.id as respaldo_uuid, mr.model_id as modelo_respaldo,
       c.temperatura, c.max_tokens_salida, c.instrucciones_extra,
       coalesce(sv.contenido, (select s.contenido from skill_versiones s
         where s.agente_id = a.id and s.activa order by s.version desc limit 1)) as skill
from agente_config c
join agentes a on a.id = c.agente_id
join modelos_ia mp on mp.id = c.modelo_id and mp.activo
left join modelos_ia mr on mr.id = c.modelo_respaldo_id and mr.activo
left join skill_versiones sv on sv.id = c.skill_version_id
where c.activo;

-- Aviso en vivo para la Agencia de Marketing 3D: cada cambio de un paso se publica en el canal 'pasos'
create or replace function avisar_paso() returns trigger language plpgsql as $$
begin
  perform pg_notify('pasos', json_build_object('id', new.id, 'agente_id', new.agente_id,
    'estado', new.estado, 'ejecucion_id', new.ejecucion_id)::text);
  return new;
end $$;

create trigger t_avisar_paso after insert or update on pasos_ejecucion
  for each row execute function avisar_paso();

-- Mismo canal en vivo para la campana (HU-26) y la barra de la vista 3D: avisos nuevos y
-- cambios de estado de una ejecución (C3, D62).
create or replace function avisar_aviso() returns trigger language plpgsql as $$
begin
  perform pg_notify('avisos', json_build_object('id', new.id, 'tipo', new.tipo)::text);
  return new;
end $$;

create trigger t_avisar_aviso after insert on avisos
  for each row execute function avisar_aviso();

create or replace function avisar_ejecucion() returns trigger language plpgsql as $$
begin
  perform pg_notify('ejecuciones', json_build_object('id', new.id, 'tipo', new.tipo, 'estado', new.estado)::text);
  return new;
end $$;

create trigger t_avisar_ejecucion after insert or update of estado on ejecuciones
  for each row execute function avisar_ejecucion();
