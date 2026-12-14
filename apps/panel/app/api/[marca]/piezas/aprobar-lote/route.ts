// HU-09: POST /api/{marca}/piezas/aprobar-lote con { desde, hasta }.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { aprobarLote } from "@/lib/piezas";

export const POST = rutaDeMarca(async (req, { marca }) => Response.json(await aprobarLote(db(marca), await leerJson(req))));
