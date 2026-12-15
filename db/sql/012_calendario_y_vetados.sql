-- 012_calendario_y_vetados.sql · F3b (HU-16, HU-17 y HU-19). Corre en las dos bases (D142).
-- 1. Palabras clave de los 5 temas vetados de 011, para que el estilo los revise.
-- 2. Una fecha local necesita su distrito.
-- 3. Una tendencia que toca un tema vetado activo nunca queda marcada para usar.

-- ── 1. Palabras clave (se editan en Ajustes › Temas vetados) ──
update temas_vetados set palabras = array['elecciones','elección','candidato','candidata','candidatos','congreso',
  'congresista','partido político','votar','voto','campaña electoral','JNE','ONPE']
 where tema = 'política y elecciones';
update temas_vetados set palabras = array['tragedia','accidente','fallecimiento','falleció','fallecido','luto',
  'incendio','terremoto','huaico','víctimas']
 where tema = 'tragedias, accidentes y fallecimientos';
update temas_vetados set palabras = array['misa','iglesia','religión','religioso','oración','rezar']
 where tema = 'religión, salvo saludos en feriados religiosos';
update temas_vetados set palabras = array['Alianza Lima','Universitario','Sporting Cristal','clásico del fútbol',
  'barra brava','hinchas']
 where tema = 'rivalidades entre clubes de fútbol';
-- 'competidores mencionados por nombre' queda sin palabras: los nombres los pone el dueño.

-- ── 2. Fecha local con distrito (HU-17) ──
alter table fechas_clave add constraint fechas_clave_local_con_distrito
  check (tipo <> 'local' or distrito_id is not null);

-- ── 3. Tendencias y temas vetados (HU-19 CA1) ──
-- Minúsculas, sin tildes y con espacios entre palabras, igual que packages/estilo.
create function texto_comparable(t text) returns text
  language sql immutable as $$
  select ' ' || trim(regexp_replace(translate(lower(coalesce(t, '')), 'áéíóúüàèìòùäëïö', 'aeiouuaeiouaeio'),
                                    '[^a-z0-9ñ]+', ' ', 'g')) || ' '
$$;

-- El primer tema vetado activo que toca el texto, o null.
create function tema_vetado_de(t text) returns text
  language sql stable as $$
  select v.tema
    from temas_vetados v, unnest(v.palabras) p
   where v.activo and trim(p) <> ''
     and position(texto_comparable(p) in texto_comparable(t)) > 0
   order by v.tema
   limit 1
$$;

create function tendencia_sin_vetados() returns trigger
  language plpgsql as $$
declare
  vetado text;
begin
  if new.usar then
    vetado := tema_vetado_de(new.tema || ' ' || coalesce(new.detalle, ''));
    if vetado is not null then
      new.usar := false;
      new.motivo := 'Toca un tema vetado: ' || vetado || '.';
    end if;
  end if;
  return new;
end
$$;

create trigger tendencias_sin_vetados before insert or update on tendencias
  for each row execute function tendencia_sin_vetados();
