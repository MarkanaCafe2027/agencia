// HU-21 desde la Biblioteca: POST /api/{marca}/biblioteca/{id}/usar { programada_para, red|null }.
import { rutaDeMarca } from "@/lib/api";
import { usarEnPieza } from "@/lib/biblioteca";
import { db } from "@/lib/db";
import { lanzarDesdeEntorno } from "@/lib/ejecuciones";
import { leerJson } from "@/lib/errores";

type P = { marca: string; id: string };

export const POST = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await usarEnPieza(db(marca), marca, params.id, await leerJson(req), lanzarDesdeEntorno), { status: 202 }),
);
