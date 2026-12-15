// GET /api/{marca}/voces (HU-31): el catálogo de voces y los proveedores de voz.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { listarVoces } from "@/lib/voces";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await listarVoces(db(marca), marca)));
