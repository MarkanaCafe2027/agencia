// GET /api/{marca}/piezas/{id}: detalle. PATCH: editar a mano (HU-10).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { detallePieza, editar } from "@/lib/piezas";

type P = { marca: string; id: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await detallePieza(db(marca), params.id)));

export const PATCH = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await editar(db(marca), params.id, await leerJson(req))),
);
