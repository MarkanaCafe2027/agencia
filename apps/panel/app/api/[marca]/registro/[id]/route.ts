// HU-33: GET /api/{marca}/registro/{ejecucion_id}: la ejecución con sus pasos en orden.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { detalleEjecucion } from "@/lib/registro";

type P = { marca: string; id: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await detalleEjecucion(db(marca), params.id)));
