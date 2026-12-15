// HU-13: POST /api/{marca}/piezas/{id}/elegir { alternativa_id, aprobar } (D143). La elegida queda
// vigente; la original y las demás alternativas de la ronda, descartadas.
import { elegir } from "@/lib/alternativas";
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

type P = { marca: string; id: string };

export const POST = rutaDeMarca<P>(async (req, { marca, params }) => Response.json(await elegir(db(marca), params.id, await leerJson(req))));
