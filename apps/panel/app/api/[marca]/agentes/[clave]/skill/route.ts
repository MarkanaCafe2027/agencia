// HU-28: Ver skill. GET /api/{marca}/agentes/{clave}/skill (solo lectura).
import { skillDe } from "@/lib/agentes";
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";

type P = { marca: string; clave: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await skillDe(db(marca), params.clave)), {
  permitirApagada: true,
});
