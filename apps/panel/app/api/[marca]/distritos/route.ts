// HU-16: GET y POST /api/{marca}/distritos (Ajustes › Público).
import { rutaDeMarca } from "@/lib/api";
import { crearDistrito, listarDistritos } from "@/lib/contexto";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await listarDistritos(db(marca))), { permitirApagada: true });

export const POST = rutaDeMarca(
  async (req, { marca }) => Response.json(await crearDistrito(db(marca), await leerJson(req)), { status: 201 }),
  { permitirApagada: true },
);
