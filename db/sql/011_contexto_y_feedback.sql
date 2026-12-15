-- 011_contexto_y_feedback.sql · Paso 9 (F3a). Es el 007_contexto_y_feedback.sql del plan:
-- 007 a 010 ya se usaron, así que va con el número siguiente (D141). Corre en las dos bases;
-- los permisos van en 011_contexto_y_feedback_permisos_<marca>.sql.
-- Cambios frente al plan (D141): sin piezas.red (la red sale de cuenta_social_id), piezas.objetivo
-- con 'reservas' (CLAUDE.md), fechas_clave con el tipo 'empresa' y la Navidad de 2026, y
-- ejecuciones.tipo conserva pieza_foto y montaje.

-- ── 1. Zona de servicio ──
-- Los distritos son donde Markana atiende eventos, no lugares donde se para el carrito.
create table distritos_objetivo (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,                       -- 'Miraflores', 'Surquillo'
  peso int not null default 3 check (peso between 1 and 5),   -- prioridad
  latitud numeric(9,6), longitud numeric(9,6),       -- para el clima (F2)
  notas text,                                        -- aniversario, ferias, tipo de eventos
  activo boolean not null default true
);

-- ── 2. Calendario editable ──
create table fechas_clave (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  nombre text not null,
  tipo text not null check (tipo in ('feriado','comercial','local','marca','empresa')),
  distrito_id uuid references distritos_objetivo(id) on delete set null,   -- null = todo el Perú
  relevancia int not null default 3 check (relevancia between 1 and 5),
  idea_base text,                                    -- cómo conecta con la marca
  unique (fecha, nombre)
);

-- Los 16 feriados nacionales de 2027 y fechas comerciales (plan, Paso 9), más la Navidad de 2026.
insert into fechas_clave (fecha, nombre, tipo, relevancia) values
  ('2026-12-25','Navidad','feriado',5),
  ('2027-01-01','Año Nuevo','feriado',3), ('2027-03-25','Jueves Santo','feriado',2),
  ('2027-03-26','Viernes Santo','feriado',2), ('2027-05-01','Día del Trabajo','feriado',2),
  ('2027-06-07','Batalla de Arica y Día de la Bandera','feriado',2),
  ('2027-06-29','San Pedro y San Pablo','feriado',2),
  ('2027-07-23','Día de la Fuerza Aérea del Perú','feriado',1),
  ('2027-07-28','Fiestas Patrias','feriado',5), ('2027-07-29','Fiestas Patrias','feriado',4),
  ('2027-08-06','Batalla de Junín','feriado',1), ('2027-08-30','Santa Rosa de Lima','feriado',3),
  ('2027-10-08','Combate de Angamos','feriado',1), ('2027-11-01','Todos los Santos','feriado',2),
  ('2027-12-08','Inmaculada Concepción','feriado',2), ('2027-12-09','Batalla de Ayacucho','feriado',1),
  ('2027-12-25','Navidad','feriado',5),
  ('2027-02-14','San Valentín','comercial',4), ('2027-05-09','Día de la Madre','comercial',5),
  ('2027-06-20','Día del Padre','comercial',4),
  ('2027-08-27','Día del Café Peruano','comercial',5),
  ('2027-10-31','Día de la Canción Criolla','comercial',4),
  -- Gratificaciones: las empresas celebran; es fecha de empresa (sugiere LinkedIn, D139).
  ('2027-07-15','Pago de gratificaciones','empresa',3),
  ('2027-12-15','Pago de gratificaciones','empresa',3);

-- ── 3. Lo que está de moda esa semana (lo llenan los lectores de F2) ──
create table tendencias (
  id uuid primary key default gen_random_uuid(),
  semana date not null,
  fuente text not null check (fuente in ('google_trends','tiktok','noticias','clima','manual')),
  tema text not null, detalle text, enlace text,
  relevancia int check (relevancia between 1 and 5),
  usar boolean not null default false,
  motivo text,                                       -- por qué sí o por qué no
  creada_en timestamptz not null default now()
);

-- ── 4. Temas que nunca se tocan ──
create table temas_vetados (
  id uuid primary key default gen_random_uuid(),
  tema text not null unique,
  palabras text[] not null default '{}',             -- palabras clave que revisa el estilo
  activo boolean not null default true
);
insert into temas_vetados (tema) values
  ('política y elecciones'), ('tragedias, accidentes y fallecimientos'),
  ('religión, salvo saludos en feriados religiosos'),
  ('rivalidades entre clubes de fútbol'), ('competidores mencionados por nombre');

-- ── 5. Formato, red y versiones de cada pieza ──
-- La red principal es la de cuenta_social_id (no hay columna red: D141).
alter table piezas
  add column combinacion text
    check (combinacion in ('texto_imagen','texto_carrusel','texto_video','solo_video','solo_texto')),
  add column redes_extra jsonb not null default '[]',   -- [{"red": "facebook", "formato": "reel", "texto": "..."}]
  add column motivo text,                               -- por qué ese formato y esa red
  add column contexto jsonb,                            -- {"tipo": "fecha", "referencia": "...", "distritos": []}
  add column objetivo text check (objetivo in ('reservas','ventas','comunidad','informar')),
  add column version int not null default 1,
  add column pieza_padre_id uuid references piezas(id);

alter table piezas drop constraint piezas_estado_check;
alter table piezas add constraint piezas_estado_check
  check (estado in ('borrador','rehaciendo','aprobada','publicada','descartada','error'));

-- ── 6. Tu feedback y lo que la agencia aprende de él ──
create table feedback (
  id uuid primary key default gen_random_uuid(),
  pieza_id uuid references piezas(id),               -- null = comentario sobre todo el plan
  ejecucion_id uuid references ejecuciones(id),
  texto text not null check (length(texto) >= 10),
  cambiar text[] not null default '{todo}',          -- texto, imagen, video, audio, formato, red, horario, todo
  alternativas int not null default 2 check (alternativas between 1 and 3),
  ronda int not null default 1 check (ronda between 1 and 3),
  estado text not null default 'pendiente' check (estado in ('pendiente','procesando','listo','error')),
  creado_en timestamptz not null default now()
);

create table preferencias_marca (
  id uuid primary key default gen_random_uuid(),
  regla text not null,                               -- 'Prefiere videos solo con música, sin voz'
  origen text not null default 'feedback' check (origen in ('feedback','manual')),
  veces int not null default 1,
  activa boolean not null default false,             -- la activas tú desde el panel
  actualizada_en timestamptz not null default now()
);

alter table ejecuciones drop constraint ejecuciones_tipo_check;
alter table ejecuciones add constraint ejecuciones_tipo_check
  check (tipo in ('plan_semanal','metricas','respuestas','pieza_foto','montaje','rehacer','tendencias'));
