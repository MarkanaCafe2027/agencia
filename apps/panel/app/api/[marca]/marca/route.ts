// HU-34: GET y PATCH /api/{marca}/marca (propuesta, público y tono). Funciona con la marca apagada.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { guardarFicha, leerFicha } from "@/lib/ficha";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await leerFicha(db(marca), marca)), {
  permitirApagada: true,
});

export const PATCH = rutaDeMarca(
  async (req, { marca }) => Response.json(await guardarFicha(db(marca), marca, await leerJson(req))),
  { permitirApagada: true },
);
