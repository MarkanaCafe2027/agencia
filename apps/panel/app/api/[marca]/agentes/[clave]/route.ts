// HU-28: PATCH /api/{marca}/agentes/{clave} con { modelo, respaldo, temperatura, max_tokens_salida, skill_version_id }.
import { cambiarAgente } from "@/lib/agentes";
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

type P = { marca: string; clave: string };

export const PATCH = rutaDeMarca<P>(
  async (req, { marca, params }) => Response.json(await cambiarAgente(db(marca), params.clave, await leerJson(req))),
  { permitirApagada: true },
);
