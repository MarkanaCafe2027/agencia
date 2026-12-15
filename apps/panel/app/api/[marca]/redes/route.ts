// HU-34: GET /api/{marca}/redes, las cuentas de la marca (solo lectura). Funciona con la marca apagada.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { listarRedes } from "@/lib/ficha";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await listarRedes(db(marca))), {
  permitirApagada: true,
});
