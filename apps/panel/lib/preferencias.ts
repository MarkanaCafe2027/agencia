// HU-15 (Paso 9.5, D144): Ajustes › Preferencias. Propuestas (inactivas, con cuántas veces se pidió
// y sus comentarios de origen) y activas. Solo las activas entran a {{preferencias}}; como máximo 20.

import type pg from "pg";
import { ErrorApi } from "./errores";

export const MAX_ACTIVAS = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Origen {
  id: string;
  texto: string;
  pieza_id: string | null;
  creado_en: string;
}

export interface Preferencia {
  id: string;
  regla: string;
  origen: "feedback" | "manual";
  veces: number;
  activa: boolean;
  actualizada_en: string;
  comentarios: Origen[];
}

export interface Preferencias {
  propuestas: Preferencia[];
  activas: Preferencia[];
  max_activas: number;
}

export async function listarPreferencias(db: pg.Pool): Promise<Preferencias> {
  const { rows } = await db.query(
    `select p.id, p.regla, p.origen, p.veces, p.activa, p.actualizada_en,
            coalesce((select json_agg(json_build_object('id', f.id, 'texto', f.texto, 'pieza_id', f.pieza_id, 'creado_en', f.creado_en)
                                      order by f.creado_en)
                        from feedback f where f.id = any(p.feedback_ids)), '[]') as comentarios
       from preferencias_marca p
      order by p.veces desc, p.actualizada_en desc`,
  );
  const todas: Preferencia[] = rows.map((r) => ({ ...r, actualizada_en: new Date(r.actualizada_en).toISOString() }));
  return { propuestas: todas.filter((p) => !p.activa), activas: todas.filter((p) => p.activa), max_activas: MAX_ACTIVAS };
}

function leerRegla(valor: unknown): string {
  const regla = typeof valor === "string" ? valor.trim() : "";
  if (regla.length < 5 || regla.length > 200) throw new ErrorApi(400, "REGLA_INVALIDA", "La regla tiene de 5 a 200 caracteres.");
  return regla;
}

async function exigirCupo(db: pg.Pool | pg.PoolClient, sin: string | null = null) {
  const { rows } = await db.query(`select count(*)::int as n from preferencias_marca where activa and id is distinct from $1`, [sin]);
  if (rows[0].n >= MAX_ACTIVAS) {
    throw new ErrorApi(409, "MAX_PREFERENCIAS", `Ya tienes ${MAX_ACTIVAS} preferencias activas. Desactiva alguna antes de activar otra.`);
  }
}

function repetida(e: unknown): never {
  if ((e as { code?: string }).code === "23505") throw new ErrorApi(409, "PREFERENCIA_REPETIDA", "Esa regla ya existe.");
  throw e;
}

/** POST: una regla manual, activa. */
export async function crearPreferencia(db: pg.Pool, cuerpo: Record<string, unknown>): Promise<Preferencia> {
  const regla = leerRegla(cuerpo.regla);
  await exigirCupo(db);
  const { rows } = await db
    .query(`insert into preferencias_marca (regla, origen, activa) values ($1, 'manual', true) returning id`, [regla])
    .catch(repetida);
  return (await listarPreferencias(db)).activas.find((p) => p.id === rows[0].id)!;
}

function idValido(id: string) {
  if (!UUID.test(id)) throw new ErrorApi(404, "PREFERENCIA_NO_EXISTE", "Esa preferencia no existe.");
}

/** PATCH: cambiar el texto, activar o desactivar. */
export async function cambiarPreferencia(db: pg.Pool, id: string, cuerpo: Record<string, unknown>): Promise<Preferencia> {
  idValido(id);
  const cambios: string[] = [];
  const valores: unknown[] = [id];
  if (cuerpo.regla !== undefined) {
    valores.push(leerRegla(cuerpo.regla));
    cambios.push(`regla = $${valores.length}`);
  }
  if (cuerpo.activa !== undefined) {
    if (typeof cuerpo.activa !== "boolean") throw new ErrorApi(400, "DATOS_INVALIDOS", "activa es true o false.");
    if (cuerpo.activa) await exigirCupo(db, id);
    valores.push(cuerpo.activa);
    cambios.push(`activa = $${valores.length}`);
  }
  if (!cambios.length) throw new ErrorApi(400, "DATOS_INVALIDOS", "Manda regla o activa.");
  const { rowCount } = await db
    .query(`update preferencias_marca set ${cambios.join(", ")}, actualizada_en = now() where id = $1`, valores)
    .catch(repetida);
  if (!rowCount) throw new ErrorApi(404, "PREFERENCIA_NO_EXISTE", "Esa preferencia no existe.");
  const l = await listarPreferencias(db);
  return [...l.activas, ...l.propuestas].find((p) => p.id === id)!;
}

export async function borrarPreferencia(db: pg.Pool, id: string): Promise<{ borrada: string }> {
  idValido(id);
  const { rowCount } = await db.query(`delete from preferencias_marca where id = $1`, [id]);
  if (!rowCount) throw new ErrorApi(404, "PREFERENCIA_NO_EXISTE", "Esa preferencia no existe.");
  return { borrada: id };
}
