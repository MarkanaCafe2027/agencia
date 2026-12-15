-- 006_audio.sql · Paso 8.3 a 8.6 (E3a). Voces, música y montaje de cada video.
-- Corre en las dos bases; los permisos van en 006_audio_permisos_<marca>.sql.
-- Cambios frente al plan (docs/decisiones.md, D127): modelos MODELO_* como en 005 (se llenan en
-- 13.7), proveedores simulados para local, idioma es-US (corrección 8) y medios_generados.tipo
-- con voz y música. piezas.etiqueta_ia ya existe desde 001.

-- ── 1. Nuevos tipos para el interruptor ──
alter table proveedores_medios drop constraint proveedores_medios_tipo_check;
alter table proveedores_medios add constraint proveedores_medios_tipo_check
  check (tipo in ('imagen','video','voz','musica'));
alter table medios_config drop constraint medios_config_tipo_check;
alter table medios_config add constraint medios_config_tipo_check
  check (tipo in ('imagen','video','voz','musica'));
alter table medios_generados drop constraint medios_generados_tipo_check;
alter table medios_generados add constraint medios_generados_tipo_check
  check (tipo in ('imagen','video','voz','musica'));

-- costo_unidad_usd: voz por carácter; música por pista de 30 s.
insert into proveedores_medios (clave, nombre, tipo, modelo, secreto, costo_unidad_usd) values
  ('google_tts_gemini', 'Google Gemini-TTS', 'voz', 'MODELO_GEMINI_TTS', null, null),
  ('google_tts_chirp3', 'Google Chirp 3 HD', 'voz', 'MODELO_CHIRP3', null, 0.00003),
  ('elevenlabs', 'ElevenLabs', 'voz', 'MODELO_ELEVENLABS', current_database() || '-elevenlabs-key', 0.0001),
  ('vertex_lyria', 'Vertex AI Lyria', 'musica', 'MODELO_LYRIA', null, 0.06),
  -- Solo en local (MEDIOS_MODO=simulado): espeak-ng y una pista hecha con FFmpeg, sin costo.
  ('simulado_voz', 'Simulado (local)', 'voz', 'simulado', null, 0),
  ('simulado_musica', 'Simulado (local)', 'musica', 'simulado', null, 0);

insert into medios_config (tipo, proveedor_id, respaldo_id, habilitado, limite_mensual_usd)
select 'voz', p.id, r.id, false, 5 from proveedores_medios p, proveedores_medios r
 where p.clave = 'google_tts_gemini' and r.clave = 'google_tts_chirp3';
insert into medios_config (tipo, proveedor_id, habilitado, limite_mensual_usd)
select 'musica', id, false, 5 from proveedores_medios where clave = 'vertex_lyria';

-- ── 2. Catálogo de voces de la marca ──
create table voces (
  id uuid primary key default gen_random_uuid(),
  clave text not null unique,              -- 'narradora', 'barista', 'cliente'
  descripcion text not null,               -- quién es y cuándo usarla
  proveedor_id uuid not null references proveedores_medios(id),
  voz_id text not null,                    -- nombre de la voz en el proveedor
  idioma text not null default 'es-US',    -- corrección 8: es-US o latinoamericano neutro
  estilo text,                             -- tono, ritmo y acento por defecto
  activa boolean not null default true
);

insert into voces (clave, descripcion, proveedor_id, voz_id, estilo)
select v.clave, v.descripcion, p.id, v.voz_id, v.estilo
  from proveedores_medios p, (values
    ('narradora', 'Voz principal de la marca en los reels', 'VOZ_1',
     'cálida y cercana, ritmo tranquilo, español latinoamericano neutro, sin tono de locutor'),
    ('barista', 'Quien prepara el café; habla poco y con confianza', 'VOZ_2',
     'relajado y amable, frases cortas, una sonrisa en la voz'),
    ('cliente', 'Cliente en diálogos breves: una mamá o un papá que celebra', 'VOZ_3',
     'natural y espontánea, como hablando con un amigo')
  ) as v(clave, descripcion, voz_id, estilo)
 where p.clave = 'google_tts_gemini';

-- Cambiar la voz: una línea. Falla si la voz o el proveedor no existen o no son de voz.
create or replace function usar_voz(p_clave text, p_proveedor text, p_voz_id text)
returns void language plpgsql as $$
declare v_id uuid;
begin
  select id into v_id from proveedores_medios where clave = p_proveedor and tipo = 'voz' and activo;
  if v_id is null then raise exception 'No hay un proveedor de voz activo con la clave %', p_proveedor; end if;
  if coalesce(trim(p_voz_id), '') = '' then raise exception 'Falta el nombre de la voz'; end if;
  update voces set proveedor_id = v_id, voz_id = trim(p_voz_id) where clave = p_clave;
  if not found then raise exception 'No existe la voz %', p_clave; end if;
end;
$$;

-- ── 3. Pistas y montaje de cada video ──
alter table medios_generados add column rol text check (rol in ('imagen','clip','voz','musica'));

create table montajes (
  id uuid primary key default gen_random_uuid(),
  pieza_id uuid not null references piezas(id),
  edl jsonb not null,                      -- lista de edición (D129)
  archivo_final text,
  subtitulos text,                         -- WebVTT para el reproductor del panel (HU-23)
  duracion_s numeric(5,2),
  lufs numeric(5,2),                       -- volumen integrado medido (HU-23 CA2)
  estado text not null default 'pendiente'
    check (estado in ('pendiente','renderizando','ok','error')),
  error text,
  alerta text,                             -- qué revisar (voz que no cupo, sin logo...)
  creado_en timestamptz not null default now()
);
create index montajes_pieza on montajes (pieza_id, creado_en desc);
