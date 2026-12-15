// HU-27: el Analista lee los resultados de la semana pasada antes que el Director (Paso 7.3).
// Recibe una fila por pieza publicada en los últimos 7 días con sus últimas métricas. Su reporte se
// valida y se recorta (como máximo 5 aprendizajes y 3 cambios), y con menos de 3 piezas publicadas
// la confianza queda en baja. El reporte normalizado queda como salida de su paso y entra como
// {{reporte_analista}} en el plan.

import { z } from 'zod';
import { fechaLima, sumarDias } from './config.js';
import { llamarAgente } from './especialista.js';
import { extraerJson } from './json.js';
import { tipoDeMedio } from './publicador.js';
import type { ConfigAgente, Dependencias } from './tipos.js';

export const MAX_APRENDIZAJES = 5;
export const MAX_CAMBIOS = 3;
export const MAX_DESTACADAS = 3;
export const MIN_PIEZAS_CONFIANZA = 3;
export const DIAS_ANALISIS = 7;

const destacada = z.object({ pieza_id: z.string(), por_que: z.string() });
const textos = z.array(z.unknown()).transform((l) => l.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()));

const esquemaRespuesta = z.object({
  mejores: z.array(z.unknown()).catch([]).default([]),
  peores: z.array(z.unknown()).catch([]).default([]),
  aprendizajes: textos.catch([]).default([]),
  cambios_proxima_semana: textos.catch([]).default([]),
  confianza: z.enum(['alta', 'media', 'baja']).catch('baja').default('baja'),
});

export interface Reporte {
  semana: { desde: string; hasta: string };
  piezas_analizadas: number;
  mejores: { pieza_id: string; por_que: string }[];
  peores: { pieza_id: string; por_que: string }[];
  aprendizajes: string[];
  cambios_proxima_semana: string[];
  confianza: 'alta' | 'media' | 'baja';
}

export class ErrorReporte extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorReporte';
  }
}

/** Valida y recorta la respuesta del Analista. Solo quedan piezas que de verdad analizó. */
export function normalizarReporte(texto: string, piezas: string[], semana: Reporte['semana']): Reporte {
  let crudo: unknown;
  try {
    crudo = extraerJson(texto);
  } catch {
    throw new ErrorReporte('El Analista no respondió un JSON válido.');
  }
  const r = esquemaRespuesta.safeParse(crudo);
  if (!r.success) throw new ErrorReporte('El reporte del Analista no tiene la forma esperada.');
  const validas = new Set(piezas);
  const filtrar = (l: unknown[]) =>
    l
      .map((x) => destacada.safeParse(x))
      .flatMap((x) => (x.success && validas.has(x.data.pieza_id) ? [x.data] : []))
      .slice(0, MAX_DESTACADAS);
  return {
    semana,
    piezas_analizadas: piezas.length,
    mejores: filtrar(r.data.mejores),
    peores: filtrar(r.data.peores),
    aprendizajes: r.data.aprendizajes.slice(0, MAX_APRENDIZAJES),
    cambios_proxima_semana: r.data.cambios_proxima_semana.slice(0, MAX_CAMBIOS),
    confianza: piezas.length < MIN_PIEZAS_CONFIANZA ? 'baja' : r.data.confianza,
  };
}

/** Piezas publicadas en los últimos 7 días, cada una con sus últimas métricas. */
export async function datosDeLaSemana(deps: Dependencias) {
  const ahora = deps.ahora();
  const { rows } = await deps.db.query(
    `select p.id as pieza_id, c.red, p.formato, p.archivo, p.idea, left(p.texto, 280) as texto,
            to_char(p.publicada_en at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI') as publicada,
            to_char(m.fecha, 'YYYY-MM-DD') as fecha_metricas, m.alcance, m.reproducciones, m.guardados, m.compartidos,
            m.comentarios, m.clics, m.mensajes
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
       left join lateral (select * from metricas where pieza_id = p.id order by fecha desc limit 1) m on true
      where p.estado = 'publicada' and p.publicada_en > $1::timestamptz - make_interval(days => $2)
        and p.publicada_en <= $1
      order by p.publicada_en`,
    [ahora, DIAS_ANALISIS],
  );
  return rows.map(({ archivo, ...r }) => ({
    ...r,
    medio: tipoDeMedio(archivo),
    sin_metricas: r.alcance === null,
  }));
}

/**
 * Corre al Analista dentro de la ejecución del plan. Sin piezas publicadas en la semana no lo
 * llama. Si falla o responde mal, el plan sigue con el reporte anterior (su paso queda en error).
 */
export async function correrAnalista(deps: Dependencias, ejecucionId: string, analista: ConfigAgente | undefined): Promise<Reporte | null> {
  if (!analista) return null;
  const hoy = fechaLima(deps.ahora());
  const semana = { desde: sumarDias(hoy, -DIAS_ANALISIS), hasta: sumarDias(hoy, -1) };
  const piezas = await datosDeLaSemana(deps);
  if (!piezas.length) {
    deps.log.info(`plan_semanal ${ejecucionId}: sin piezas publicadas en 7 días, el Analista no corre.`);
    return null;
  }
  const tarea = [
    `Semana del ${semana.desde} al ${semana.hasta}: ${piezas.length} piezas publicadas.`,
    piezas.length < MIN_PIEZAS_CONFIANZA ? 'Son pocas: tu confianza tiene que ser baja.' : '',
    `Como máximo ${MAX_APRENDIZAJES} aprendizajes, ${MAX_CAMBIOS} cambios y ${MAX_DESTACADAS} mejores y peores, con su pieza_id.`,
    'Las piezas con sin_metricas=true se publicaron a mano: no tienen números, no las compares.',
    `Piezas (JSON):\n${JSON.stringify(piezas)}`,
  ]
    .filter(Boolean)
    .join('\n');
  try {
    const salida = await llamarAgente(deps, ejecucionId, analista, [{ rol: 'user', contenido: tarea }]);
    const reporte = normalizarReporte(
      salida,
      piezas.map((p) => p.pieza_id),
      semana,
    );
    await deps.db.query(
      `update pasos_ejecucion set salida = $3, actualizado_en = now()
        where id = (select id from pasos_ejecucion where ejecucion_id = $1 and agente_id = $2 and estado = 'ok'
                     order by creado_en desc limit 1)`,
      [ejecucionId, analista.agenteId, JSON.stringify(reporte)],
    );
    return reporte;
  } catch (e) {
    const motivo = (e as Error).message;
    if (e instanceof ErrorReporte) {
      await deps.db.query(
        `update pasos_ejecucion set estado = 'error', error = $3, actualizado_en = now()
          where id = (select id from pasos_ejecucion where ejecucion_id = $1 and agente_id = $2 and estado = 'ok'
                       order by creado_en desc limit 1)`,
        [ejecucionId, analista.agenteId, motivo],
      );
    }
    deps.log.error(`plan_semanal ${ejecucionId}: el Analista falló, el plan sigue con el reporte anterior. ${motivo}`);
    return null;
  }
}

// ---------- HU-15 (Paso 9.5, D144): preferencias aprendidas del feedback ----------

export const DIAS_FEEDBACK = 28;
export const MIN_VECES_PREFERENCIA = 3;

const esquemaPreferencias = z.object({
  reglas: z
    .array(z.object({ regla: z.string(), feedback_ids: z.array(z.string()).default([]) }).catch({ regla: '', feedback_ids: [] }))
    .catch([])
    .default([]),
});

/** Solo grupos de 3 comentarios o más que de verdad le pasamos, con una regla de 5 a 200 caracteres. */
export function normalizarPreferencias(texto: string, ids: string[]): { regla: string; feedback_ids: string[] }[] {
  let crudo: unknown;
  try {
    crudo = extraerJson(texto);
  } catch {
    return [];
  }
  const validos = new Set(ids);
  return esquemaPreferencias.parse(crudo).reglas.flatMap((r) => {
    const regla = r.regla.trim();
    const de = [...new Set(r.feedback_ids.filter((id) => validos.has(id)))];
    return regla.length >= 5 && regla.length <= 200 && de.length >= MIN_VECES_PREFERENCIA ? [{ regla, feedback_ids: de }] : [];
  });
}

/**
 * Antes del plan, el Analista lee los comentarios del dueño de las últimas 4 semanas, agrupa los
 * pedidos parecidos y propone una regla (apagada) por grupo de 3 o más. Si la regla ya existe, suma
 * los comentarios nuevos a `veces`. Un fallo no detiene el plan.
 */
export async function proponerPreferencias(deps: Dependencias, ejecucionId: string, analista: ConfigAgente | undefined): Promise<number> {
  if (!analista) return 0;
  const { rows } = await deps.db.query(
    `select id, texto, to_char(creado_en at time zone 'America/Lima', 'YYYY-MM-DD') as fecha
       from feedback where creado_en > $1::timestamptz - make_interval(days => $2) order by creado_en`,
    [deps.ahora(), DIAS_FEEDBACK],
  );
  if (rows.length < MIN_VECES_PREFERENCIA) return 0;
  const tarea = [
    `Estos son los comentarios del dueño de las últimas 4 semanas (${rows.length}).`,
    `Agrupa los pedidos parecidos y propone una regla corta y general por cada grupo que aparezca ${MIN_VECES_PREFERENCIA} veces o más.`,
    'Responde solo el JSON {"reglas": [{"regla": "Usar menos emojis", "feedback_ids": ["id", "id", "id"]}]}. Si no hay grupos, {"reglas": []}.',
    `Comentarios (JSON):\n${JSON.stringify(rows)}`,
  ].join('\n');
  try {
    const salida = await llamarAgente(deps, ejecucionId, analista, [{ rol: 'user', contenido: tarea }]);
    const reglas = normalizarPreferencias(salida, rows.map((r) => r.id));
    for (const r of reglas) {
      await deps.db.query(
        `insert into preferencias_marca (regla, origen, feedback_ids, veces) values ($1, 'feedback', $2::uuid[], cardinality($2::uuid[]))
         on conflict (lower(btrim(regla))) do update
           set veces = preferencias_marca.veces
                       + (select count(*) from unnest(excluded.feedback_ids) x where not x = any(preferencias_marca.feedback_ids))::int,
               feedback_ids = array(select distinct unnest(preferencias_marca.feedback_ids || excluded.feedback_ids)),
               actualizada_en = now()`,
        [r.regla, r.feedback_ids],
      );
    }
    deps.log.info(`plan_semanal ${ejecucionId}: el Analista propuso ${reglas.length} preferencias.`);
    return reglas.length;
  } catch (e) {
    deps.log.error(`plan_semanal ${ejecucionId}: no se pudieron proponer preferencias. ${(e as Error).message}`);
    return 0;
  }
}
