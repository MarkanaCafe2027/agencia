// HU-28: GET /api/{marca}/agentes. Funciona con la marca apagada (HU-34: Ajustes sí se usa).
import { listarAgentes } from "@/lib/agentes";
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await listarAgentes(db(marca))), {
  permitirApagada: true,
});
