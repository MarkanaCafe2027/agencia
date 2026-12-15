// HU-28: Ajustes › Agentes y modelos. Lee y cambia agente_config de la marca. Hace lo mismo
// que asignar_modelo (modelo, respaldo y temperatura) y además tokens de salida y versión del skill.

import type pg from "pg";
import { z } from "zod";
import { ErrorApi } from "./errores";

export interface ModeloDisponible {
  model_id: string;
  nombre: string;
  acepta_imagenes: boolean;
}

export interface VersionSkill {
  id: string;
  version: number;
  creada_en: string;
}

export interface AgenteAjustes {
  clave: string;
  nombre: string;
  rol: string;
  modelo: string;
  respaldo: string | null;
  temperatura: number;
  max_tokens_salida: number;
  /** null = la última versión activa. */
  skill_version_id: string | null;
  versiones: VersionSkill[];
  costo_promedio_30d: number | null;
  actualizado_en: string;
}

export async function modelosDisponibles(db: pg.Pool | pg.PoolClient): Promise<ModeloDisponible[]> {
  const { rows } = await db.query(
    `select model_id, nombre, acepta_imagenes from modelos_ia where activo and not entrena_con_datos order by nombre`,
  );
  return rows;
}

export async function listarAgentes(db: pg.Pool): Promise<{ agentes: AgenteAjustes[]; modelos: ModeloDisponible[] }> {
  const [agentes, versiones, modelos] = await Promise.all([
    db.query(
      `with por_ejecucion as (
         select agente_id, ejecucion_id, sum(costo_usd) as total
           from pasos_ejecucion where creado_en >= now() - interval '30 days' and costo_usd is not null
          group by agente_id, ejecucion_id
       )
       select a.id, a.clave, a.nombre, a.rol, mp.model_id as modelo, mr.model_id as respaldo,
              c.temperatura, c.max_tokens_salida, c.skill_version_id, c.actualizado_en,
              (select avg(total) from por_ejecucion pe where pe.agente_id = a.id) as costo
         from agentes a
         join agente_config c on c.agente_id = a.id
         join modelos_ia mp on mp.id = c.modelo_id
         left join modelos_ia mr on mr.id = c.modelo_respaldo_id
        order by a.rol desc, a.nombre`,
    ),
    db.query(`select id, agente_id, version, creada_en from skill_versiones where activa order by version desc`),
    modelosDisponibles(db),
  ]);
  return {
    modelos,
    agentes: agentes.rows.map((a) => ({
      clave: a.clave,
      nombre: a.nombre,
      rol: a.rol,
      modelo: a.modelo,
      respaldo: a.respaldo,
      temperatura: Number(a.temperatura),
      max_tokens_salida: a.max_tokens_salida,
      skill_version_id: a.skill_version_id,
      versiones: versiones.rows
        .filter((v) => v.agente_id === a.id)
        .map((v) => ({ id: v.id, version: v.version, creada_en: new Date(v.creada_en).toISOString() })),
      costo_promedio_30d: a.costo == null ? null : Math.round(Number(a.costo) * 10000) / 10000,
      actualizado_en: new Date(a.actualizado_en).toISOString(),
    })),
  };
}

/** Texto del skill que usa el agente: la versión elegida o, si no hay, la última activa. Solo lectura. */
export async function skillDe(db: pg.Pool, clave: string): Promise<{ clave: string; version: number; contenido: string }> {
  const { rows } = await db.query(
    `select a.clave, coalesce(sv.version, ult.version) as version, coalesce(sv.contenido, ult.contenido) as contenido
       from agentes a
       join agente_config c on c.agente_id = a.id
       left join skill_versiones sv on sv.id = c.skill_version_id
       left join lateral (select version, contenido from skill_versiones s
                           where s.agente_id = a.id and s.activa order by s.version desc limit 1) ult on true
      where a.clave = $1`,
    [clave],
  );
  if (!rows[0]) throw new ErrorApi(404, "AGENTE_NO_EXISTE", `No existe el agente "${clave}".`);
  if (rows[0].contenido == null) throw new ErrorApi(404, "SKILL_NO_EXISTE", "Este agente todavía no tiene skill cargado.");
  return rows[0];
}

const esquemaCambio = z
  .object({
    modelo: z.string().min(1).optional(),
    respaldo: z.string().min(1).nullable().optional(),
    temperatura: z.number().min(0, "La temperatura va de 0 a 2.").max(2, "La temperatura va de 0 a 2.").optional(),
    max_tokens_salida: z
      .number()
      .int("Los tokens de salida son un número entero.")
      .min(256, "Los tokens de salida van de 256 a 32,000.")
      .max(32000, "Los tokens de salida van de 256 a 32,000.")
      .optional(),
    skill_version_id: z.string().uuid("La versión del skill no es válida.").nullable().optional(),
  })
  .strict()
  .refine((o) => Object.keys(o).length > 0, { message: "No llegó ningún cambio." });

/** HU-28: PATCH /api/{marca}/agentes/{clave}. */
export async function cambiarAgente(db: pg.Pool, clave: string, entrada: unknown) {
  const leido = esquemaCambio.safeParse(entrada);
  if (!leido.success) throw new ErrorApi(400, "DATOS_INVALIDOS", leido.error.issues.map((i) => i.message).join(" "));
  const cambios = leido.data;

  const c = await db.connect();
  try {
    await c.query("begin");
    const { rows } = await c.query(
      `select a.id as agente_id, mp.model_id as modelo, mr.model_id as respaldo, cfg.skill_version_id
         from agentes a join agente_config cfg on cfg.agente_id = a.id
         join modelos_ia mp on mp.id = cfg.modelo_id left join modelos_ia mr on mr.id = cfg.modelo_respaldo_id
        where a.clave = $1 for update of cfg`,
      [clave],
    );
    const actual = rows[0];
    if (!actual) throw new ErrorApi(404, "AGENTE_NO_EXISTE", `No existe el agente "${clave}".`);

    const modelo = cambios.modelo ?? actual.modelo;
    const respaldo = cambios.respaldo === undefined ? actual.respaldo : cambios.respaldo;
    if (respaldo && respaldo === modelo) {
      throw new ErrorApi(400, "RESPALDO_IGUAL", "El respaldo tiene que ser un modelo distinto del principal.");
    }

    const disponibles = new Map((await modelosDisponibles(c)).map((m) => [m.model_id, m]));
    const idDe = async (modelId: string) => {
      if (!disponibles.has(modelId)) {
        throw new ErrorApi(400, "MODELO_NO_DISPONIBLE", `El modelo "${modelId}" no está activo o entrena con tus datos.`);
      }
      return (await c.query(`select id from modelos_ia where model_id = $1`, [modelId])).rows[0].id as string;
    };
    const sets: string[] = [];
    const valores: unknown[] = [actual.agente_id];
    const poner = (columna: string, valor: unknown) => {
      valores.push(valor);
      sets.push(`${columna} = $${valores.length}`);
    };
    if (cambios.modelo !== undefined) poner("modelo_id", await idDe(cambios.modelo));
    if (cambios.respaldo !== undefined) poner("modelo_respaldo_id", cambios.respaldo ? await idDe(cambios.respaldo) : null);
    if (cambios.temperatura !== undefined) poner("temperatura", Math.round(cambios.temperatura * 10) / 10);
    if (cambios.max_tokens_salida !== undefined) poner("max_tokens_salida", cambios.max_tokens_salida);
    if (cambios.skill_version_id !== undefined) {
      if (cambios.skill_version_id) {
        const { rowCount } = await c.query(
          `select 1 from skill_versiones where id = $1 and agente_id = $2 and activa`,
          [cambios.skill_version_id, actual.agente_id],
        );
        if (!rowCount) throw new ErrorApi(400, "SKILL_INVALIDO", "Esa versión del skill no es de este agente o no está activa.");
      }
      poner("skill_version_id", cambios.skill_version_id);
    }
    await c.query(`update agente_config set ${sets.join(", ")}, actualizado_en = now() where agente_id = $1`, valores);
    await c.query("commit");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  const { agentes } = await listarAgentes(db);
  return agentes.find((a) => a.clave === clave)!;
}
