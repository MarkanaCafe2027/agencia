// HU-05: Generar plan ahora. El panel crea la ejecución (para devolver su id) y lanza el
// trabajo pasándole EJECUCION_ID; el worker la usa en lugar de crear otra (D44).
//   LANZADOR=local:    POST http://worker-{marca}:8081/lanzar (servidor-local del worker).
//   LANZADOR=cloudrun: API de Cloud Run Jobs (13.6, D148). Ejecuta el trabajo {marca}-{trabajo}
//                      con TAREA y las variables como variables de entorno propias de esa ejecución.

import type pg from "pg";
import { leerComentarioPlan } from "./comentario-plan";
import { ErrorApi } from "./errores";
import { tokenGoogle } from "./google";
import type { Marca } from "./marcas";
import { elegirRedes, redesParaPlan } from "./redes-plan";

/** Igual que el worker: una ejecución en curso por más de 100 minutos se da por caída (el trabajo dura 90, D160). */
export const MINUTOS_CAIDA = 100;

type Consulta = Pick<pg.Pool, "query">;

/**
 * D177: cierra como error las ejecuciones de cualquier tipo que siguen «en curso» después de
 * MINUTOS_CAIDA. Ningún trabajo dura más de 90 minutos: si Cloud Run lo cortó por tiempo, el
 * worker no alcanzó a cerrarla y la Agencia la mostraba corriendo para siempre. `tipo` limita a uno.
 */
export async function cerrarCaidas(db: Consulta, tipo?: string): Promise<number> {
  const { rowCount } = await db.query(
    `update ejecuciones set estado = 'error', terminada_en = now()
      where estado = 'en_curso' and iniciada_en < now() - make_interval(mins => $1)
        and ($2::text is null or tipo = $2)`,
    [MINUTOS_CAIDA, tipo ?? null],
  );
  return rowCount ?? 0;
}

export type Lanzar = (marca: Marca, tarea: string, variables: Record<string, string>) => Promise<void>;

/**
 * Trabajo de Cloud Run de cada tarea que lanza el panel. Las tareas cortas que piden FFmpeg o
 * medios (foto, montaje, muestra de voz) usan el trabajo de alternativas, que tiene 2 GB y 2 CPU.
 */
export const TRABAJO_DE_TAREA: Record<string, string> = {
  plan_semanal: "plan",
  tendencias: "tendencias",
  rehacer: "rehacer",
  pieza_foto: "rehacer",
  montaje: "rehacer",
  muestra_voz: "rehacer",
};

type Fetch = typeof fetch;

/** LANZADOR=cloudrun: POST .../jobs/{marca}-{trabajo}:run con las variables como entorno (D148). */
export async function lanzarEnCloudRun(
  marca: Marca,
  tarea: string,
  variables: Record<string, string>,
  env: Record<string, string | undefined> = process.env,
  fetchFn: Fetch = fetch,
): Promise<void> {
  const trabajo = TRABAJO_DE_TAREA[tarea];
  if (!trabajo) throw new ErrorApi(500, "TAREA_SIN_TRABAJO", `La tarea ${tarea} no se lanza desde el panel.`);
  const proyecto = env.GOOGLE_CLOUD_PROJECT;
  const region = env.REGION;
  if (!proyecto || !region) throw new ErrorApi(500, "LANZADOR_SIN_PROYECTO", "Faltan GOOGLE_CLOUD_PROJECT y REGION en el panel.");
  const nombres = Object.keys(variables);
  if (nombres.some((n) => !/^[A-Z][A-Z0-9_]*$/.test(n) || n === "TAREA" || n === "MARCA")) {
    throw new ErrorApi(500, "VARIABLE_INVALIDA", "Las variables de la tarea tienen un nombre inválido.");
  }
  const url = `https://run.googleapis.com/v2/projects/${encodeURIComponent(proyecto)}/locations/${encodeURIComponent(region)}/jobs/${marca}-${trabajo}:run`;
  const cuerpo = {
    overrides: {
      containerOverrides: [{ env: [{ name: "TAREA", value: tarea }, ...nombres.map((n) => ({ name: n, value: variables[n] }))] }],
    },
  };
  const r = await fetchFn(url, {
    method: "POST",
    headers: { authorization: `Bearer ${await tokenGoogle(fetchFn)}`, "content-type": "application/json" },
    body: JSON.stringify(cuerpo),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`Cloud Run respondió ${r.status} al lanzar ${marca}-${trabajo}.`);
}

export const lanzarDesdeEntorno: Lanzar = async (marca, tarea, variables) => {
  const modo = process.env.LANZADOR ?? "local";
  if (modo === "cloudrun") return lanzarEnCloudRun(marca, tarea, variables);
  if (modo !== "local") throw new ErrorApi(500, "LANZADOR_INVALIDO", "LANZADOR debe ser local o cloudrun.");
  const base = process.env[`WORKER_URL_${marca.toUpperCase()}`];
  if (!base) throw new ErrorApi(500, "LANZADOR_SIN_URL", `Falta WORKER_URL_${marca.toUpperCase()}.`);
  const r = await fetch(new URL("/lanzar", base), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tarea, variables }),
    signal: AbortSignal.timeout(10_000),
  });
  if (r.status !== 202) throw new Error(`El worker respondió ${r.status}.`);
};

export async function hayPlanEnCurso(db: pg.Pool): Promise<boolean> {
  const { rowCount } = await db.query(
    `select 1 from ejecuciones where tipo = 'plan_semanal' and estado = 'en_curso'
       and iniciada_en >= now() - make_interval(mins => $1)`,
    [MINUTOS_CAIDA],
  );
  return !!rowCount;
}

/** HU-05 y E3c: `redes` son las que eligió el dueño; sin ellas, las sugeridas (D139). */
export async function generarPlan(
  db: pg.Pool,
  marca: Marca,
  lanzar: Lanzar = lanzarDesdeEntorno,
  redesPedidas?: unknown,
  /** D167: lo que el dueño espera de este plan (opcional). */
  comentarioPedido?: unknown,
): Promise<string> {
  const comentario = leerComentarioPlan(comentarioPedido);
  if (!comentario.ok) throw new ErrorApi(400, "COMENTARIO_INVALIDO", comentario.mensaje);
  const redes = elegirRedes(redesPedidas, await redesParaPlan(db));
  const c = await db.connect();
  let id: string;
  try {
    await c.query("begin");
    // Mismo bloqueo que el worker: dos clics seguidos no crean dos ejecuciones.
    await c.query(`select pg_advisory_xact_lock(hashtext('plan_semanal'))`);
    await cerrarCaidas(c, "plan_semanal");
    const { rowCount } = await c.query(
      `select 1 from ejecuciones where tipo = 'plan_semanal' and estado = 'en_curso'`,
    );
    if (rowCount) throw new ErrorApi(409, "EJECUCION_EN_CURSO", "Ya se está generando un plan. Espera a que termine.");
    const { rows } = await c.query(
      `insert into ejecuciones (tipo, estado, redes, comentario) values ('plan_semanal', 'en_curso', $1, $2) returning id`,
      [redes, comentario.valor],
    );
    id = rows[0].id;
    await c.query("commit");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }

  try {
    await lanzar(marca, "plan_semanal", { EJECUCION_ID: id });
  } catch (e) {
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [id]);
    if (e instanceof ErrorApi) throw e;
    console.error("No pude lanzar el plan:", (e as Error).message);
    throw new ErrorApi(500, "LANZAMIENTO_FALLIDO", "No pude lanzar el plan. Revisa que el worker esté corriendo.");
  }
  return id;
}
