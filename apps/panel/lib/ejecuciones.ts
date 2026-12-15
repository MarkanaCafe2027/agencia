// HU-05: Generar plan ahora. El panel crea la ejecución (para devolver su id) y lanza el
// trabajo pasándole EJECUCION_ID; el worker la usa en lugar de crear otra (D44).
//   LANZADOR=local:    POST http://worker-{marca}:8081/lanzar (servidor-local del worker).
//   LANZADOR=cloudrun: API de Cloud Run Jobs (Paso 13).

import type pg from "pg";
import { ErrorApi } from "./errores";
import type { Marca } from "./marcas";
import { elegirRedes, redesParaPlan } from "./redes-plan";

/** Igual que el worker: una ejecución en curso por más de 45 minutos se da por caída. */
const MINUTOS_CAIDA = 45;

export type Lanzar = (marca: Marca, tarea: string, variables: Record<string, string>) => Promise<void>;

export const lanzarDesdeEntorno: Lanzar = async (marca, tarea, variables) => {
  const modo = process.env.LANZADOR ?? "local";
  if (modo !== "local") {
    throw new ErrorApi(500, "LANZADOR_NO_DISPONIBLE", "El lanzamiento en Cloud Run llega en el Paso 13.");
  }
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
): Promise<string> {
  const redes = elegirRedes(redesPedidas, await redesParaPlan(db));
  const c = await db.connect();
  let id: string;
  try {
    await c.query("begin");
    // Mismo bloqueo que el worker: dos clics seguidos no crean dos ejecuciones.
    await c.query(`select pg_advisory_xact_lock(hashtext('plan_semanal'))`);
    await c.query(
      `update ejecuciones set estado = 'error', terminada_en = now()
        where tipo = 'plan_semanal' and estado = 'en_curso' and iniciada_en < now() - make_interval(mins => $1)`,
      [MINUTOS_CAIDA],
    );
    const { rowCount } = await c.query(
      `select 1 from ejecuciones where tipo = 'plan_semanal' and estado = 'en_curso'`,
    );
    if (rowCount) throw new ErrorApi(409, "EJECUCION_EN_CURSO", "Ya se está generando un plan. Espera a que termine.");
    const { rows } = await c.query(
      `insert into ejecuciones (tipo, estado, redes) values ('plan_semanal', 'en_curso', $1) returning id`,
      [redes],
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
