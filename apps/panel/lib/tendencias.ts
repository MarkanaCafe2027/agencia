// F4 (HU-18, Paso 9.2, D145): Semana › Tendencias. Lo que trajo la corrida del domingo agrupado por
// fuente, el estado de cada fuente y el interruptor Usar. Lo que cambias a mano queda «ajustado» y
// el worker lo respeta al volver a actualizar.

import type pg from "pg";
import { lanzarDesdeEntorno, type Lanzar } from "./ejecuciones";
import { ErrorApi } from "./errores";
import { esFecha, fechaLima, lunesDe, sumarDias } from "./hora";
import type { Marca } from "./marcas";

export const FUENTES = ["google_trends", "tiktok", "noticias", "clima"] as const;
export type Fuente = (typeof FUENTES)[number] | "manual";

export const NOMBRE_FUENTE: Record<Fuente, string> = {
  google_trends: "Google Trends",
  tiktok: "TikTok",
  noticias: "Noticias",
  clima: "Clima",
  manual: "Agregadas a mano",
};

/** Más de esto en curso se da por caída (como el plan). */
const MINUTOS_CAIDA = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Igual que el worker: el domingo ya cuenta la semana siguiente. */
export const semanaDeTendencias = (hoy: string) => lunesDe(sumarDias(hoy, 1));

export interface Tendencia {
  id: string;
  fuente: Fuente;
  tema: string;
  detalle: string | null;
  enlace: string | null;
  relevancia: number | null;
  usar: boolean;
  motivo: string | null;
  ajustada: boolean;
}

export interface EstadoFuente {
  fuente: Fuente;
  estado: "ok" | "fallo" | "omitida";
  filas?: number;
  error?: string;
  motivo?: string;
}

export interface Tendencias {
  semana: string;
  /** La última corrida (de cualquier semana), con el estado de cada fuente. */
  ultima: { id: string; estado: "en_curso" | "ok" | "error"; iniciada_en: string; terminada_en: string | null; fuentes: EstadoFuente[] } | null;
  en_curso: boolean;
  grupos: { fuente: Fuente; tendencias: Tendencia[] }[];
}

export async function listarTendencias(db: pg.Pool, semanaPedida?: string | null): Promise<Tendencias> {
  if (semanaPedida && !esFecha(semanaPedida)) throw new ErrorApi(400, "SEMANA_INVALIDA", "semana es una fecha AAAA-MM-DD.");
  const semana = semanaPedida ? lunesDe(semanaPedida) : semanaDeTendencias(fechaLima(new Date()));
  const [{ rows }, { rows: ej }] = await Promise.all([
    db.query(
      `select id, fuente, tema, detalle, enlace, relevancia, usar, motivo, ajustada from tendencias
        where semana = $1 order by relevancia desc nulls last, tema`,
      [semana],
    ),
    db.query(
      `select id, estado, iniciada_en, terminada_en, fuentes,
              (estado = 'en_curso' and iniciada_en >= now() - make_interval(mins => $1)) as vigente
         from ejecuciones where tipo = 'tendencias' order by iniciada_en desc limit 1`,
      [MINUTOS_CAIDA],
    ),
  ]);
  const orden: Fuente[] = [...FUENTES, "manual"];
  const grupos = orden
    .map((fuente) => ({ fuente, tendencias: rows.filter((r) => r.fuente === fuente) as Tendencia[] }))
    .filter((g) => g.tendencias.length);
  const e = ej[0];
  return {
    semana,
    ultima: e
      ? {
          id: e.id,
          estado: e.estado,
          iniciada_en: new Date(e.iniciada_en).toISOString(),
          terminada_en: e.terminada_en ? new Date(e.terminada_en).toISOString() : null,
          fuentes: (e.fuentes ?? []) as EstadoFuente[],
        }
      : null,
    en_curso: !!e?.vigente,
    grupos,
  };
}

/** PATCH { usar }: queda ajustada a mano. Un tema vetado no se puede encender (lo impide la base). */
export async function cambiarUsar(db: pg.Pool, id: string, cuerpo: Record<string, unknown>): Promise<Tendencia> {
  if (!UUID.test(id)) throw new ErrorApi(404, "TENDENCIA_NO_EXISTE", "Esa tendencia no existe.");
  if (typeof cuerpo.usar !== "boolean") throw new ErrorApi(400, "DATOS_INVALIDOS", "usar es true o false.");
  const { rows } = await db.query(
    `update tendencias set usar = $2, ajustada = true where id = $1
     returning id, fuente, tema, detalle, enlace, relevancia, usar, motivo, ajustada`,
    [id, cuerpo.usar],
  );
  if (!rows[0]) throw new ErrorApi(404, "TENDENCIA_NO_EXISTE", "Esa tendencia no existe.");
  if (cuerpo.usar && !rows[0].usar) {
    throw new ErrorApi(409, "TEMA_VETADO", `No se puede usar: ${rows[0].motivo ?? "toca un tema vetado"}`);
  }
  return rows[0];
}

/** Actualizar ahora: POST /api/{marca}/ejecuciones { tipo: "tendencias" }. */
export async function actualizarTendencias(db: pg.Pool, marca: Marca, lanzar: Lanzar = lanzarDesdeEntorno): Promise<string> {
  const c = await db.connect();
  let id: string;
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtext('tendencias'))`);
    await c.query(
      `update ejecuciones set estado = 'error', terminada_en = now()
        where tipo = 'tendencias' and estado = 'en_curso' and iniciada_en < now() - make_interval(mins => $1)`,
      [MINUTOS_CAIDA],
    );
    const { rowCount } = await c.query(`select 1 from ejecuciones where tipo = 'tendencias' and estado = 'en_curso'`);
    if (rowCount) throw new ErrorApi(409, "EJECUCION_EN_CURSO", "Ya se están trayendo las tendencias. Espera a que termine.");
    const { rows } = await c.query(`insert into ejecuciones (tipo, estado) values ('tendencias', 'en_curso') returning id`);
    id = rows[0].id;
    await c.query("commit");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  try {
    await lanzar(marca, "tendencias", { EJECUCION_ID: id });
  } catch (e) {
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [id]);
    if (e instanceof ErrorApi) throw e;
    console.error("No pude lanzar tendencias:", (e as Error).message);
    throw new ErrorApi(500, "LANZAMIENTO_FALLIDO", "No pude pedir las tendencias. Revisa que el worker esté corriendo.");
  }
  return id;
}
