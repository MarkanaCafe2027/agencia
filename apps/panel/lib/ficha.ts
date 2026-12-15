// HU-34 y D150: Ajustes › Marca (la ficha: propuesta, público y tono) y Ajustes › Redes (las
// cuentas de la marca, solo lectura). Funcionan con la marca apagada: así se llena la consultora
// sin activarla. Encender una marca no se hace aquí: son los 7 pasos del plan (PASOS_ACTIVAR).

import type pg from "pg";
import { ErrorApi } from "./errores";
import { enMarcasActivas, type Marca } from "./marcas";

export interface Ficha {
  nombre: string;
  color: string;
  propuesta: string;
  publico: string;
  tono: string;
  /** Encendida en su base (marca.reglas.activa) y en MARCAS_ACTIVAS. */
  activa: boolean;
  actualizada_en: string;
}

export const CAMPOS_FICHA = ["propuesta", "publico", "tono"] as const;
export const MAX_CAMPO = 2000;

/** «Cuando quieras activar la consultora» (Paso 14 del plan): el interruptor solo los muestra. */
export const PASOS_ACTIVAR = [
  "Completa la ficha (tono, público, servicios y reglas) y lee su libro de marca con el MCP de Figma.",
  "Reemplaza los valores de relleno de sus secretos con las claves reales.",
  "Ajusta las instrucciones extra de sus agentes: tono experto.",
  "Crea sus tres programaciones en Cloud Scheduler, igual que las de Markana.",
  "Cambia MARCAS_ACTIVAS=markana,consultora en el panel.",
  "Configura las redes que vayas a usar (sin LinkedIn), con sus tokens en Secret Manager.",
  "Repite la prueba de aislamiento del subpaso 14.2 (infra/21_aislamiento.sh).",
] as const;

export async function leerFicha(db: pg.Pool, marca: Marca): Promise<Ficha> {
  const { rows } = await db.query(
    `select nombre, color_hex, coalesce(propuesta, '') as propuesta, coalesce(publico, '') as publico,
            coalesce(tono, '') as tono, coalesce((reglas->>'activa')::boolean, true) as activa, actualizada_en
       from marca`,
  );
  const r = rows[0];
  if (!r) throw new ErrorApi(500, "MARCA_SIN_FICHA", `La base ${marca} no tiene su ficha en la tabla marca.`);
  return {
    nombre: r.nombre,
    color: r.color_hex,
    propuesta: r.propuesta,
    publico: r.publico,
    tono: r.tono,
    activa: r.activa && enMarcasActivas(marca),
    actualizada_en: new Date(r.actualizada_en).toISOString(),
  };
}

/** PATCH: solo propuesta, público y tono. Nombre, color y reglas.activa no se tocan desde aquí. */
export async function guardarFicha(db: pg.Pool, marca: Marca, cuerpo: Record<string, unknown>): Promise<Ficha> {
  const extra = Object.keys(cuerpo).filter((k) => !(CAMPOS_FICHA as readonly string[]).includes(k));
  if (extra.length) {
    throw new ErrorApi(400, "DATOS_INVALIDOS", `Solo se guardan propuesta, público y tono (sobra: ${extra.join(", ")}).`);
  }
  const valores: (string | null)[] = [];
  const cambios: string[] = [];
  for (const campo of CAMPOS_FICHA) {
    const v = cuerpo[campo];
    if (v === undefined) continue;
    if (typeof v !== "string") throw new ErrorApi(400, "DATOS_INVALIDOS", `${campo} es un texto.`);
    const t = v.trim();
    if (t.length > MAX_CAMPO) throw new ErrorApi(400, "DATOS_INVALIDOS", `${campo} tiene más de ${MAX_CAMPO} caracteres.`);
    valores.push(t || null);
    cambios.push(`${campo} = $${valores.length}`);
  }
  if (!cambios.length) throw new ErrorApi(400, "DATOS_INVALIDOS", "Manda propuesta, público o tono.");
  await db.query(`update marca set ${cambios.join(", ")}, actualizada_en = now()`, valores);
  return leerFicha(db, marca);
}

export interface Red {
  id: string;
  red: string;
  handle: string;
  publica_auto: boolean;
  activa: boolean;
}

export async function listarRedes(db: pg.Pool): Promise<Red[]> {
  const { rows } = await db.query(
    `select id, red, handle, publica_auto, activa from cuentas_sociales order by activa desc, red, handle`,
  );
  return rows;
}
