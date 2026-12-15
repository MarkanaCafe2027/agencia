// HU-26: avisos del panel. avisar() guarda una fila en la tabla avisos de la marca (igual que
// src/avisos.ts del worker). Los enlaces se guardan sin la marca ("/semana"); el panel les antepone
// /{marca}, así un aviso de Markana solo puede abrir pantallas de Markana.

import type pg from "pg";
import { ErrorApi } from "./errores";

export const TIPOS_AVISO = ["plan_listo", "alternativas_listas", "paquete_hora", "error", "limite_gasto", "pieza_lista"] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];

export interface Aviso {
  id: string;
  tipo: TipoAviso;
  mensaje: string;
  enlace: string | null;
  leido: boolean;
  creado_en: string;
}

/** Solo rutas internas del panel: "/semana", "/registro?ejecucion=…". Nada de "//otro.sitio" ni "https:". */
export function enlaceDeMarca(marca: string, enlace: string | null): string | null {
  if (!enlace || !enlace.startsWith("/") || enlace.startsWith("//") || enlace.includes("\\")) return null;
  return `/${marca}${enlace}`;
}

export async function avisar(db: pg.Pool, tipo: TipoAviso, mensaje: string, enlace: string | null = null) {
  await db.query("insert into avisos (tipo, mensaje, enlace) values ($1, $2, $3)", [tipo, mensaje, enlace]);
}

export async function listarAvisos(db: pg.Pool, marca: string, soloNoLeidos = false): Promise<{ no_leidos: number; avisos: Aviso[] }> {
  const [lista, cuenta] = await Promise.all([
    db.query(
      `select id, tipo, mensaje, enlace, leido, creado_en from avisos
        ${soloNoLeidos ? "where not leido" : ""} order by creado_en desc limit 30`,
    ),
    db.query(`select count(*)::int as n from avisos where not leido`),
  ]);
  return {
    no_leidos: cuenta.rows[0].n,
    avisos: lista.rows.map((a) => ({
      id: a.id,
      tipo: a.tipo,
      mensaje: a.mensaje,
      enlace: enlaceDeMarca(marca, a.enlace),
      leido: a.leido,
      creado_en: new Date(a.creado_en).toISOString(),
    })),
  };
}

export async function marcarLeido(db: pg.Pool, id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErrorApi(404, "AVISO_NO_EXISTE", "Ese aviso no existe.");
  const { rowCount } = await db.query(`update avisos set leido = true where id = $1`, [id]);
  if (!rowCount) throw new ErrorApi(404, "AVISO_NO_EXISTE", "Ese aviso no existe.");
}
