// GET /api/{marca}/voces (HU-31): el catálogo de voces y los proveedores de voz. Funciona con la
// marca apagada (HU-34: Ajustes sí se usa, D150).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { listarVoces } from "@/lib/voces";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await listarVoces(db(marca), marca)), {
  permitirApagada: true,
});
