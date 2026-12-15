// HU-19: GET y POST /api/{marca}/temas-vetados (Ajustes › Temas vetados).
import { rutaDeMarca } from "@/lib/api";
import { crearTema, listarTemas } from "@/lib/contexto";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await listarTemas(db(marca))), { permitirApagada: true });

export const POST = rutaDeMarca(
  async (req, { marca }) => Response.json(await crearTema(db(marca), await leerJson(req)), { status: 201 }),
  { permitirApagada: true },
);
