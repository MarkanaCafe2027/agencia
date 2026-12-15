// HU-14 (D144). GET /api/{marca}/ejecuciones/{id}/feedback: las piezas del plan que se rehacen.
// POST con { texto, excluir }: guarda el comentario y lanza rehacer en modo plan. Responde 202.
import { rutaDeMarca } from "@/lib/api";
import { comentarPlan, piezasParaComentar } from "@/lib/comentar-plan";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

type P = { marca: string; id: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await piezasParaComentar(db(marca), params.id)));

export const POST = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await comentarPlan(db(marca), marca, params.id, await leerJson(req)), { status: 202 }),
);
