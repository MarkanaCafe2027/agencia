// Ficha corta de cada marca para el selector y el color del panel.

import { COLOR } from "@agencia/estilo";
import { db } from "./db";
import { ErrorApi } from "./errores";
import { MARCAS, enMarcasActivas, type Marca } from "./marcas";

export interface ResumenMarca {
  slug: Marca;
  nombre: string;
  color: string;
  /**
   * false si marca.reglas->>'activa' = 'false' (la consultora empieza apagada) o si la marca no
   * está en MARCAS_ACTIVAS (D150).
   */
  activa: boolean;
}

export async function resumenMarca(marca: Marca): Promise<ResumenMarca> {
  const { rows } = await db(marca).query(
    `select nombre, color_hex, coalesce((reglas->>'activa')::boolean, true) as activa from marca`,
  );
  if (!rows[0]) throw new ErrorApi(500, "MARCA_SIN_FICHA", `La base ${marca} no tiene su ficha en la tabla marca.`);
  return { slug: marca, nombre: rows[0].nombre, color: rows[0].color_hex, activa: rows[0].activa && enMarcasActivas(marca) };
}

/** Todas las marcas. Si una base no responde, aparece como apagada en vez de romper el panel. */
export async function resumenMarcas(): Promise<ResumenMarca[]> {
  return Promise.all(
    MARCAS.map((m) =>
      resumenMarca(m).catch((e) => {
        console.error(`No pude leer la marca ${m}:`, (e as Error).message);
        return { slug: m, nombre: m, color: COLOR.negro, activa: false };
      }),
    ),
  );
}

/** Lanza 423 MARCA_APAGADA si la marca está apagada. */
export async function exigirActiva(marca: Marca): Promise<ResumenMarca> {
  const r = await resumenMarca(marca);
  if (!r.activa) {
    throw new ErrorApi(423, "MARCA_APAGADA", `${r.nombre} está apagada. Actívala desde Ajustes.`);
  }
  return r;
}
