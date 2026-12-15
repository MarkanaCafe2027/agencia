// HU-13: GET /api/{marca}/piezas/{id}/versiones → la cadena completa (original y alternativas de
// cada ronda) con sus comentarios (D143).
import { versiones } from "@/lib/alternativas";
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";

type P = { marca: string; id: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await versiones(db(marca), params.id)));
