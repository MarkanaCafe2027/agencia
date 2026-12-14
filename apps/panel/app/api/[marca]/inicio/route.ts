// HU-03: GET /api/{marca}/inicio devuelve todo lo de Inicio en una sola respuesta.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { datosInicio } from "@/lib/inicio";

export const GET = rutaDeMarca<{ marca: string }>(async (_req, { marca }) =>
  Response.json(await datosInicio(db(marca), marca)),
);
