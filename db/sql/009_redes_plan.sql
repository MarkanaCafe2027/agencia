-- 009_redes_plan.sql · E3c (D139). Elegir las redes del plan semanal, con sugerencia.
-- Corre en las dos bases; los permisos van en 009_redes_plan_permisos_<marca>.sql.

-- Las redes de cada plan: las que eligió el dueño o, en el plan automático, las sugeridas.
alter table ejecuciones add column redes text[];

-- Sugerencia por reglas fijas, sin IA. Una fila por red activa, con un motivo en palabras.
-- El panel la muestra al generar el plan y el worker la usa cuando nadie elige (el lunes).
--   1. LinkedIn va a mano: se sugiere cada 2 semanas.
--   2. Sin métricas en 4 semanas: Instagram y Facebook.
--   3. 10 días o más sin publicar: se sugiere y se dice cuántos.
--   4. Si no, por rendimiento: no se sugiere si su alcance promedio es menos del 30 % del de
--      la mejor red; si no tiene métricas propias, se sugiere.
create or replace function redes_sugeridas(p_ahora timestamptz default now())
returns table (red text, handle text, publica_auto boolean, sugerida boolean, motivo text)
language sql stable as $$
with cuentas as (
  select distinct on (c.red) c.red, c.handle, c.publica_auto
    from cuentas_sociales c
   where c.activa
   order by c.red, c.id
),
nombres as (
  select k.red,
         case k.red when 'instagram' then 'Instagram' when 'facebook' then 'Facebook'
                    when 'linkedin' then 'LinkedIn' when 'tiktok' then 'TikTok'
                    when 'google_business' then 'Google Business' else initcap(k.red) end as nombre
    from cuentas k
),
ultima as (
  -- Lo último que salió: publicado o, si va a mano, aprobado para esa fecha.
  select s.red, max(coalesce(p.publicada_en, p.programada_para)) as fecha
    from piezas p join cuentas_sociales s on s.id = p.cuenta_social_id
   where p.estado in ('aprobada', 'publicada')
     and coalesce(p.publicada_en, p.programada_para) <= p_ahora
   group by s.red
),
por_pieza as (
  select s.red, p.id, max(m.alcance) as alcance, max(m.guardados) as guardados
    from metricas m
    join piezas p on p.id = m.pieza_id
    join cuentas_sociales s on s.id = p.cuenta_social_id
   where m.fecha >= (p_ahora - interval '28 days')::date
   group by s.red, p.id
),
rinde as (
  select x.red, round(avg(x.alcance))::int as alcance, round(avg(x.guardados))::int as guardados
    from por_pieza x group by x.red
),
base as (
  select k.red, k.handle, k.publica_auto, n.nombre,
         floor(extract(epoch from p_ahora - u.fecha) / 86400)::int as dias,
         r.alcance, r.guardados,
         (select max(alcance) from rinde) as mejor_alcance,
         (select n2.nombre from rinde r2 join nombres n2 on n2.red = r2.red
           order by r2.alcance desc nulls last limit 1) as mejor_nombre,
         exists (select 1 from rinde) as hay_metricas
    from cuentas k
    join nombres n on n.red = k.red
    left join ultima u on u.red = k.red
    left join rinde r on r.red = k.red
)
select b.red, b.handle, b.publica_auto,
       case
         when b.red = 'linkedin' then b.dias is null or b.dias >= 14
         when not b.hay_metricas then b.red in ('instagram', 'facebook')
         when b.dias is null or b.dias >= 10 then true
         when b.alcance is null then true
         else b.alcance >= 0.3 * b.mejor_alcance
       end,
       case
         when b.red = 'linkedin' and b.dias is null then 'Va a mano: se sugiere cada 2 semanas y todavía no tiene piezas.'
         when b.red = 'linkedin' and b.dias >= 14 then format('Va a mano: se sugiere cada 2 semanas y la última fue hace %s días.', b.dias)
         when b.red = 'linkedin' then format('Va a mano: la última fue hace %s días; vuelve a tocar en %s.', b.dias,
                                             case when 14 - b.dias = 1 then '1 día' else (14 - b.dias) || ' días' end)
         when not b.hay_metricas and b.red in ('instagram', 'facebook') then 'Todavía no hay métricas: empezamos por Instagram y Facebook.'
         when not b.hay_metricas then 'Todavía no hay métricas: por ahora el foco es Instagram y Facebook.'
         when b.dias is null then 'Todavía no tiene publicaciones.'
         when b.dias >= 10 then format('%s días sin publicar.', b.dias)
         when b.alcance is null then 'Todavía no tiene métricas propias.'
         when b.alcance < 0.3 * b.mejor_alcance then format('Rinde menos: alcance promedio de %s frente a %s en %s.', b.alcance, b.mejor_alcance, b.mejor_nombre)
         else format('En 4 semanas: alcance promedio de %s y %s guardados por pieza.', b.alcance, coalesce(b.guardados, 0))
       end
  from base b
 order by case b.red when 'instagram' then 1 when 'facebook' then 2 when 'linkedin' then 3 else 4 end, b.red;
$$;
