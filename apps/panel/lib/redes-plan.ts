// E3c (D139): las redes del plan semanal. La sugerencia sale de la base (redes_sugeridas, en
// 009_redes_plan.sql), así el panel y el plan automático del worker usan las mismas reglas.

import type pg from "pg";
import { ErrorApi } from "./errores";

export interface RedPlan {
  red: string;
  nombre: string;
  handle: string;
  publica_auto: boolean;
  sugerida: boolean;
  motivo: string;
}

export const NOMBRE_RED: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  google_business: "Google Business",
  web: "Web",
};

export async function redesParaPlan(db: pg.Pool | pg.PoolClient, ahora = new Date()): Promise<RedPlan[]> {
  const { rows } = await db.query(`select * from redes_sugeridas($1)`, [ahora]);
  return rows.map((r) => ({ ...r, nombre: NOMBRE_RED[r.red] ?? r.red }));
}

/**
 * Valida las redes que eligió el dueño contra las activas. Sin `redes` en el pedido, usa las
 * sugeridas (o todas, si no hay ninguna sugerida), igual que el plan automático del worker.
 */
export function elegirRedes(pedidas: unknown, disponibles: RedPlan[]): string[] {
  if (pedidas === undefined || pedidas === null) {
    const sugeridas = disponibles.filter((r) => r.sugerida).map((r) => r.red);
    return sugeridas.length ? sugeridas : disponibles.map((r) => r.red);
  }
  if (!Array.isArray(pedidas) || pedidas.some((r) => typeof r !== "string")) {
    throw new ErrorApi(400, "REDES_INVALIDAS", "Las redes van como una lista, por ejemplo [\"instagram\"].");
  }
  const unicas = [...new Set(pedidas as string[])];
  if (!unicas.length) throw new ErrorApi(400, "SIN_REDES", "Elige al menos una red para el plan.");
  const activas = new Set(disponibles.map((r) => r.red));
  const fuera = unicas.filter((r) => !activas.has(r));
  if (fuera.length) {
    throw new ErrorApi(400, "RED_NO_ACTIVA", `Estas redes no tienen una cuenta activa: ${fuera.map((r) => NOMBRE_RED[r] ?? r).join(", ")}.`);
  }
  // En el orden de la sugerencia, no en el del clic.
  return disponibles.map((r) => r.red).filter((r) => unicas.includes(r));
}
