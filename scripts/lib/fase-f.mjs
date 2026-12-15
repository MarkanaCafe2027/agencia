// F4 (D145): la consulta y las reglas del «Listo cuando» de la Fase F (Paso 9). Las usa
// scripts/verificar-fase-f.mjs; se separan para probarlas contra la base local.

const MINUTOS_ALTERNATIVAS = 10;

/** Un solo JSON con todo lo que hace falta revisar. $1 opcional: id del plan a revisar. */
export const CONSULTA_FASE_F = `
with plan as (
  select e.id, e.estado, e.iniciada_en, (e.iniciada_en at time zone 'America/Lima')::date as dia
    from ejecuciones e
   where e.tipo = 'plan_semanal' and (coalesce($1, '') = '' or e.id::text = $1)
   order by e.iniciada_en desc limit 1
),
semana as (
  select (dia + 1 - ((extract(isodow from dia + 1)::int + 6) % 7))::date as lunes, dia from plan
),
ult_tend as (
  select id, estado, fuentes, iniciada_en from ejecuciones where tipo = 'tendencias' order by iniciada_en desc limit 1
),
fb as (
  select f.id, f.texto, f.alternativas, f.estado, f.creado_en, e.estado as estado_ejecucion, e.terminada_en,
         (select count(*) from piezas a where a.ejecucion_id = f.ejecucion_id and a.pieza_padre_id = f.pieza_id)::int as llegaron
    from feedback f left join ejecuciones e on e.id = f.ejecucion_id
   where f.pieza_id is not null and f.ejecucion_id is not null
   order by f.creado_en desc limit 1
)
select json_build_object(
  'distritos', (select count(*) from distritos_objetivo where activo)::int,
  'fechas_30', (select count(*) from fechas_clave where fecha between (now() at time zone 'America/Lima')::date
                                                       and (now() at time zone 'America/Lima')::date + 30)::int,
  'tendencias', (select json_build_object('estado', estado, 'fuentes', fuentes,
                   'con_filas', (select count(distinct fuente) from tendencias t, semana s where t.semana = s.lunes)::int)
                   from ult_tend),
  'plan', (select json_build_object('id', id, 'estado', estado, 'iniciada_en', iniciada_en) from plan),
  'piezas', coalesce((select json_agg(json_build_object('id', p.id, 'idea', p.idea, 'combinacion', p.combinacion,
                        'motivo', p.motivo, 'contexto', p.contexto))
                        from piezas p join plan on p.ejecucion_id = plan.id), '[]'::json),
  'temas', coalesce((select json_agg(t.tema) from tendencias t, semana s where t.semana = s.lunes and t.usar), '[]'::json),
  'fechas_plan', coalesce((select json_agg(f.nombre) from fechas_clave f, semana s
                            where f.fecha between s.dia and s.dia + 13), '[]'::json),
  'feedback', (select row_to_json(fb) from fb),
  'preferencias', coalesce((select json_agg(json_build_object('regla', regla,
                    'antes_del_plan', actualizada_en < (select iniciada_en from plan)))
                    from preferencias_marca where activa), '[]'::json)
)::text`;

const normal = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const cita = (referencia, nombre) => {
  const a = normal(referencia);
  const b = normal(nombre);
  return a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a));
};

/** Devuelve [{ ok, texto, manual? }] por cada punto del «Listo cuando» de 9.1 a 9.5. */
export function evaluarFaseF(d) {
  const r = [];
  const revisar = (ok, texto, manual = false) => r.push({ ok, texto, manual });

  // 9.1
  revisar(d.distritos > 0, `9.1 · Hay distritos activos en Ajustes › Público: ${d.distritos}.`);
  revisar(d.fechas_30 > 0, `9.1 · Hay fechas en los próximos 30 días: ${d.fechas_30}.`);

  // 9.2
  const t = d.tendencias;
  if (!t) revisar(false, '9.2 · Todavía no se han traído tendencias (lanza la tarea tendencias).');
  else {
    const fallidas = (t.fuentes ?? []).filter((f) => f.estado !== 'ok').map((f) => `${f.fuente} (${f.estado})`);
    revisar(t.estado === 'ok', `9.2 · La última corrida de tendencias terminó ${t.estado === 'ok' ? 'bien' : `en ${t.estado}`}${fallidas.length ? `; sin datos de ${fallidas.join(', ')}` : ''}.`);
    revisar(t.con_filas >= 3, `9.2 · Tendencias de al menos 3 fuentes para la semana del plan: ${t.con_filas}.`);
  }
  if (!d.plan) {
    revisar(false, 'No hay ningún plan semanal todavía. Lanza uno y vuelve a correr esto.');
    return r;
  }
  revisar(d.plan.estado === 'ok', `El último plan terminó ${d.plan.estado === 'ok' ? 'bien' : `en ${d.plan.estado}`}.`);
  const reales = [...d.temas, ...d.fechas_plan];
  const citadas = d.piezas.filter((p) => reales.some((n) => cita(p.contexto?.referencia, n)));
  revisar(
    citadas.length > 0,
    citadas.length
      ? `9.2 · El plan cita fechas o tendencias reales de la semana en ${citadas.length} pieza(s): ${[...new Set(citadas.map((p) => `«${p.contexto.referencia}»`))].slice(0, 3).join(', ')}.`
      : '9.2 · Ninguna pieza cita en su contexto una tendencia marcada o una fecha de los próximos 14 días.',
  );

  // 9.3
  const combinaciones = new Set(d.piezas.map((p) => p.combinacion).filter(Boolean));
  revisar(combinaciones.size >= 3, `9.3 · El plan mezcla ${combinaciones.size} combinaciones (al menos 3): ${[...combinaciones].join(', ')}.`);
  const sinMotivo = d.piezas.filter((p) => !p.motivo || p.motivo.trim().length < 20);
  revisar(sinMotivo.length === 0, sinMotivo.length ? `9.3 · Piezas sin motivo de red: ${sinMotivo.length}.` : '9.3 · Cada pieza explica por qué va en su red.');

  // 9.4
  const f = d.feedback;
  if (!f) revisar(false, '9.4 · Todavía no has pedido alternativas a ninguna pieza.');
  else {
    const minutos = f.terminada_en ? (new Date(f.terminada_en) - new Date(f.creado_en)) / 60000 : null;
    revisar(
      f.estado === 'listo' && f.llegaron >= f.alternativas,
      `9.4 · Pediste ${f.alternativas} alternativas («${f.texto}») y llegaron ${f.llegaron} (estado: ${f.estado}).`,
    );
    revisar(
      minutos !== null && minutos < MINUTOS_ALTERNATIVAS,
      minutos === null ? '9.4 · Las alternativas no terminaron.' : `9.4 · Llegaron en ${minutos.toFixed(1)} min (menos de ${MINUTOS_ALTERNATIVAS}).`,
    );
    revisar(true, '9.4 · Revisa a mano que las alternativas cumplen lo que pediste.', true);
  }

  // 9.5
  const previas = d.preferencias.filter((p) => p.antes_del_plan);
  revisar(
    previas.length > 0,
    previas.length
      ? `9.5 · El plan se hizo con ${previas.length} preferencia(s) activa(s): ${previas.map((p) => `«${p.regla}»`).join(', ')}.`
      : '9.5 · No había preferencias activas cuando se hizo el último plan.',
  );
  if (previas.length) revisar(true, '9.5 · Revisa a mano que se notan en las piezas del plan.', true);
  return r;
}
