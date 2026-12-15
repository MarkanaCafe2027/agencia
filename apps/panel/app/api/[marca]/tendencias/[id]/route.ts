// HU-18: PATCH /api/{marca}/tendencias/{id} con { usar } (D145).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { cambiarUsar } from "@/lib/tendencias";

type P = { marca: string; id: string };

export const PATCH = rutaDeMarca<P>(async (req, { marca, params }) => Response.json(await cambiarUsar(db(marca), params.id, await leerJson(req))));
