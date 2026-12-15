// HU-14 (Paso 9.4, D144): comentar el plan completo. El Director rehace, con una alternativa cada
// una, las piezas del plan que siguen en borrador (sin las que excluyas); las aprobadas y publicadas
// no se tocan. La versión nueva reemplaza a la original (queda en su historial).

import type pg from "pg";
import { lanzarDesdeEntorno, type Lanzar } from "./ejecuciones";
import { ErrorApi } from "./errores";
import type { Marca } from "./marcas";
import { enTransaccion, registrar, resumen } from "./piezas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PiezaARehacer {
  id: string;
  resumen: string;
  red: string;
  fecha: string;
  hora: string;
}

export interface PlanParaComentar {
  ejecucion_id: string;
  piezas: PiezaARehacer[];
}

/** Las piezas vigentes en borrador de un plan, contando sus versiones nuevas (alternativas elegidas). */
const PIEZAS_DEL_PLAN = `with recursive cadena as (
    select id from piezas where ejecucion_id = $1
    union all
    select p.id from piezas p join cadena c on p.pieza_padre_id = c.id
  )
  select p.id, p.texto, p.idea, c.red,
         to_char(p.programada_para at time zone 'America/Lima', 'YYYY-MM-DD') as fecha,
         to_char(p.programada_para at time zone 'America/Lima', 'HH24:MI') as hora
    from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
   where p.id in (select id from cadena) and p.vigente and p.estado = 'borrador'
   order by p.programada_para, p.creada_en`;

async function piezasDelPlan(db: pg.Pool | pg.PoolClient, ejecucionId: string): Promise<PiezaARehacer[]> {
  const { rows } = await db.query(PIEZAS_DEL_PLAN, [ejecucionId]);
  return rows.map((r) => ({ id: r.id, resumen: resumen(r.texto, r.idea), red: r.red, fecha: r.fecha, hora: r.hora }));
}

/** El plan semanal más reciente que tiene borradores vigentes en la semana que se mira (o null). */
export async function planParaComentar(db: pg.Pool, desde: string): Promise<PlanParaComentar | null> {
  const { rows } = await db.query(
    `with recursive raiz as (
       select p.id, p.pieza_padre_id, p.ejecucion_id from piezas p
        where p.vigente and p.estado = 'borrador'
          and (p.programada_para at time zone 'America/Lima')::date between $1::date and $1::date + 6
       union all
       select a.id, a.pieza_padre_id, a.ejecucion_id from piezas a join raiz r on a.id = r.pieza_padre_id
     )
     select e.id from raiz r join ejecuciones e on e.id = r.ejecucion_id
      where r.pieza_padre_id is null and e.tipo = 'plan_semanal'
      order by e.iniciada_en desc limit 1`,
    [desde],
  );
  if (!rows[0]) return null;
  return { ejecucion_id: rows[0].id, piezas: await piezasDelPlan(db, rows[0].id) };
}

function idValido(id: string) {
  if (!UUID.test(id)) throw new ErrorApi(404, "EJECUCION_NO_EXISTE", "Ese plan no existe.");
}

async function exigirPlan(db: pg.Pool | pg.PoolClient, id: string) {
  idValido(id);
  const { rows } = await db.query(`select tipo from ejecuciones where id = $1`, [id]);
  if (!rows[0]) throw new ErrorApi(404, "EJECUCION_NO_EXISTE", "Ese plan no existe.");
  if (rows[0].tipo !== "plan_semanal") throw new ErrorApi(409, "NO_ES_PLAN", "Solo se comenta un plan semanal.");
}

/** GET: las piezas que se van a rehacer, para mostrarlas con su casilla. */
export async function piezasParaComentar(db: pg.Pool, id: string): Promise<PlanParaComentar> {
  await exigirPlan(db, id);
  return { ejecucion_id: id, piezas: await piezasDelPlan(db, id) };
}

/**
 * POST /api/{marca}/ejecuciones/{id}/feedback { texto, excluir }. Guarda el feedback con el plan y
 * sin pieza, deja en «rehaciendo» las piezas que se rehacen y lanza rehacer en modo plan.
 */
export async function comentarPlan(
  db: pg.Pool,
  marca: Marca,
  id: string,
  cuerpo: Record<string, unknown>,
  lanzar: Lanzar = lanzarDesdeEntorno,
): Promise<{ feedback_id: string; ejecucion_id: string; piezas: number }> {
  const texto = typeof cuerpo.texto === "string" ? cuerpo.texto.trim() : "";
  if (texto.length < 10 || texto.length > 1000) {
    throw new ErrorApi(400, "TEXTO_INVALIDO", "Cuéntanos qué cambiar en 10 a 1,000 caracteres.");
  }
  const excluir = cuerpo.excluir ?? [];
  if (!Array.isArray(excluir) || excluir.some((x) => typeof x !== "string" || !UUID.test(x))) {
    throw new ErrorApi(400, "EXCLUIR_INVALIDO", "excluir es una lista de ids de piezas.");
  }
  const r = await enTransaccion(db, async (c) => {
    await exigirPlan(c, id);
    const { rowCount } = await c.query(
      `select 1 from feedback where ejecucion_id = $1 and pieza_id is null and estado in ('pendiente', 'procesando')`,
      [id],
    );
    if (rowCount) throw new ErrorApi(409, "EN_CURSO", "Ya se está rehaciendo este plan con tu comentario anterior.");
    const piezas = (await piezasDelPlan(c, id)).filter((p) => !excluir.includes(p.id));
    if (!piezas.length) throw new ErrorApi(409, "SIN_PIEZAS", "No queda ninguna pieza en borrador para rehacer.");
    const ids = piezas.map((p) => p.id);
    await c.query(`select id from piezas where id = any($1::uuid[]) for update`, [ids]);
    const { rows: e } = await c.query(`insert into ejecuciones (tipo, estado) values ('rehacer', 'en_curso') returning id`);
    const { rows: f } = await c.query(
      `insert into feedback (pieza_id, ejecucion_id, texto, cambiar, alternativas, ronda, excluir)
       values (null, $1, $2, '{todo}', 1, 1, $3) returning id`,
      [id, texto, excluir],
    );
    await c.query(`update piezas set estado = 'rehaciendo' where id = any($1::uuid[])`, [ids]);
    for (const p of ids) await registrar(c, p, "pedir_version", `Comentario del plan: ${texto}`);
    return { feedback_id: f[0].id as string, ejecucion_id: e[0].id as string, ids };
  });

  try {
    await lanzar(marca, "rehacer", { FEEDBACK_ID: r.feedback_id, MODO: "plan", EJECUCION_ID: r.ejecucion_id });
  } catch (e) {
    console.error("No pude lanzar rehacer del plan:", (e as Error).message);
    await db.query(`update piezas set estado = 'borrador' where id = any($1::uuid[]) and estado = 'rehaciendo'`, [r.ids]);
    await db.query(`update feedback set estado = 'error' where id = $1`, [r.feedback_id]);
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [r.ejecucion_id]);
    throw new ErrorApi(500, "LANZAMIENTO_FALLIDO", "No pude pedir que rehagan el plan. Revisa que el worker esté corriendo.");
  }
  return { feedback_id: r.feedback_id, ejecucion_id: r.ejecucion_id, piezas: r.ids.length };
}
