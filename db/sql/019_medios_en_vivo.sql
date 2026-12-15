-- 019_medios_en_vivo.sql · J2 (D162). Corre en las dos bases.
-- La Agencia de Marketing sigue en vivo la imagen, el video, la voz y la música de cada pieza.
-- 1. medios_generados.terminado_en: cuándo pasó a ok o error (para medir cuánto tardó).
--    Lo pone la base al cambiar el estado, así ningún generador del worker tiene que acordarse.
-- 2. Aviso pg_notify('medios', …) al crear un medio y cada vez que cambia su estado, con la
--    ejecución de su pieza, la idea, el proveedor y el costo: el panel lo pinta sin preguntar más.
-- Los permisos de lectura de panel_* sobre medios_generados, piezas y proveedores_medios ya están
-- en 005_medios_permisos_*.sql y 004_permisos_*.sql.

alter table medios_generados add column terminado_en timestamptz;

-- Los medios que ya terminaron quedan con su hora de creación (no se sabe cuándo terminaron).
update medios_generados set terminado_en = creado_en where estado <> 'generando';

create function marcar_fin_medio() returns trigger language plpgsql as $$
begin
  if new.estado <> 'generando' and (tg_op = 'INSERT' or old.estado is distinct from new.estado) then
    new.terminado_en := coalesce(new.terminado_en, clock_timestamp());
  elsif new.estado = 'generando' then
    new.terminado_en := null;
  end if;
  return new;
end $$;

create trigger t_fin_medio before insert or update of estado on medios_generados
  for each row execute function marcar_fin_medio();

create function avisar_medio() returns trigger language plpgsql as $$
declare
  ejecucion uuid;
  idea text;
  proveedor text;
begin
  select p.ejecucion_id, left(coalesce(p.idea, ''), 120) into ejecucion, idea from piezas p where p.id = new.pieza_id;
  select pm.nombre into proveedor from proveedores_medios pm where pm.id = new.proveedor_id;
  perform pg_notify('medios', json_build_object(
    'id', new.id, 'pieza_id', new.pieza_id, 'ejecucion_id', ejecucion, 'idea', idea,
    'tipo', new.tipo, 'rol', new.rol, 'proveedor', proveedor, 'estado', new.estado,
    'costo_usd', new.costo_usd, 'error', left(new.error, 200),
    'creado_en', new.creado_en, 'terminado_en', new.terminado_en)::text);
  return null;
end $$;

create trigger t_avisar_medio after insert or update of estado on medios_generados
  for each row execute function avisar_medio();
