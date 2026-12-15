// HU-03: todo lo que muestra Inicio, en una sola respuesta.
// Las tablas que llegan en pasos posteriores (medios_generados y medios_config en el 8,
// fechas_clave en el 9) se leen solo si ya existen; mientras tanto la tarjeta muestra 0
// o "sin límite".

import { condicionPaquete, REDES_AUTOMATICAS } from "./paquetes";
import type pg from "pg";
import { faltaCalendarioDe } from "./contexto";
import { gastoDelMes, tablaExiste } from "./gasto";
import { fechaLima } from "./hora";

export interface ProximaPieza {
  id: string;
  formato: string;
  red: string;
  handle: string;
  programada_para: string;
}

export interface AvisoInicio {
  tipo: "ejecucion_error" | "pieza_error" | "fecha_clave" | "calendario";
  mensaje: string;
  fecha: string;
  enlace: string | null;
}

export interface DatosInicio {
  hay_plan: boolean;
  por_revisar: number;
  proximas: ProximaPieza[];
  paquetes_pendientes: number;
  gasto_mes: { modelos_usd: number; medios_usd: number; limite_medios_usd: number | null };
  alternativas_en_curso: number;
  avisos: AvisoInicio[];
}

export const MENSAJE_SIN_PLAN = "Todavía no hay plan. Se genera el lunes a las 7 a.m. o con Generar plan ahora";


/**
 * Semana = de lunes a domingo en la hora de Lima. "Por revisar" cuenta los borradores
 * de la semana actual y la siguiente (por programada_para; si no tiene fecha, por creada_en).
 */
export async function datosInicio(pool: pg.Pool, marca: string, ahora: Date = new Date()): Promise<DatosInicio> {
  const t = ahora.toISOString();
  const hayFechas = await tablaExiste(pool, "fechas_clave");

  const consultas = await Promise.all([
    pool.query(
      `with semana as (
         select (date_trunc('week', ($1::timestamptz at time zone 'America/Lima'))) at time zone 'America/Lima' as inicio
       )
       select
         (select count(*) from piezas) > 0 as hay_plan,
         (select count(*) from piezas, semana
            where estado = 'borrador' and vigente
              and coalesce(programada_para, creada_en) >= semana.inicio
              and coalesce(programada_para, creada_en) < semana.inicio + interval '14 days')::int as por_revisar,
         (select count(*) from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
            where ${condicionPaquete("$2")}
              and p.programada_para <= $1::timestamptz)::int as paquetes,
         (select count(*) from piezas where estado = 'rehaciendo')::int as alternativas`,
      [t, REDES_AUTOMATICAS],
    ),
    pool.query(
      `select p.id, p.formato, c.red, c.handle, p.programada_para
         from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
        where p.estado = 'aprobada' and p.programada_para >= $1::timestamptz
        order by p.programada_para
        limit 5`,
      [t],
    ),
    pool.query(
      `select * from (
         select 'ejecucion_error' as tipo,
                'Falló la ejecución ' || replace(tipo, '_', ' ') as mensaje,
                coalesce(terminada_en, iniciada_en) as fecha,
                '/' || $2 || '/registro?ejecucion=' || id as enlace
           from ejecuciones
          where estado = 'error' and iniciada_en >= $1::timestamptz - interval '7 days'
         union all
         select 'pieza_error', 'Una pieza de ' || c.red || ' quedó con error', coalesce(p.programada_para, p.creada_en),
                '/' || $2 || '/pieza/' || p.id
           from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
          where p.estado = 'error'
       ) a order by fecha desc limit 20`,
      [t, marca],
    ),
    gastoDelMes(pool, ahora),
    hayFechas
      ? pool.query(
          `select nombre, fecha::text as fecha from fechas_clave
            where fecha >= ($1::timestamptz at time zone 'America/Lima')::date
              and fecha < ($1::timestamptz at time zone 'America/Lima')::date + 7
            order by fecha`,
          [t],
        )
      : null,
  ]);

  const [resumen, proximas, avisos, gasto, fechas] = consultas;
  const r = resumen.rows[0];

  const listaAvisos: AvisoInicio[] = avisos.rows.map((a) => ({
    tipo: a.tipo,
    mensaje: a.mensaje,
    fecha: new Date(a.fecha).toISOString(),
    enlace: a.enlace,
  }));
  // HU-17 CA4: desde el 1 de diciembre, sin fechas del año siguiente.
  const falta = hayFechas ? await faltaCalendarioDe(pool, fechaLima(ahora)) : null;
  if (falta) {
    listaAvisos.unshift({ tipo: "calendario", mensaje: `Carga el calendario de ${falta}`, fecha: fechaLima(ahora), enlace: `/${marca}/ajustes#calendario` });
  }
  for (const f of fechas?.rows ?? []) {
    listaAvisos.push({ tipo: "fecha_clave", mensaje: f.nombre, fecha: f.fecha, enlace: null });
  }

  return {
    hay_plan: r.hay_plan,
    por_revisar: r.por_revisar,
    proximas: proximas.rows.map((p) => ({
      id: p.id,
      formato: p.formato,
      red: p.red,
      handle: p.handle,
      programada_para: new Date(p.programada_para).toISOString(),
    })),
    paquetes_pendientes: r.paquetes,
    gasto_mes: gasto,
    alternativas_en_curso: r.alternativas,
    avisos: listaAvisos,
  };
}
