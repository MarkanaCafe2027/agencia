// HU-32: GET /api/{marca}/pasos/{id}: detalle de un paso para el panel lateral.
import { detallePaso } from "@/lib/agencia";
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";

type P = { marca: string; id: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await detallePaso(db(marca), params.id)));
