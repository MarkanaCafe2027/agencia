// HU-30: POST /api/{marca}/estilo/probar con { texto } → { ok, problemas }.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { probar } from "@/lib/estilo";

export const POST = rutaDeMarca(async (req, { marca }) => Response.json(await probar(db(marca), await leerJson(req))), {
  permitirApagada: true,
});
