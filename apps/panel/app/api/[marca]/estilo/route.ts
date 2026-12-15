// HU-30: GET y PUT /api/{marca}/estilo con { max_emojis, max_hashtags, max_exclamaciones, frases_prohibidas }.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { guardarEstilo, leerEstilo } from "@/lib/estilo";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await leerEstilo(db(marca))), { permitirApagada: true });

export const PUT = rutaDeMarca(async (req, { marca }) => Response.json(await guardarEstilo(db(marca), await leerJson(req))), {
  permitirApagada: true,
});
