// HU-17: PATCH y DELETE /api/{marca}/fechas/{id}.
import { rutaDeMarca } from "@/lib/api";
import { borrarFecha, cambiarFecha } from "@/lib/contexto";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

type P = { marca: string; id: string };

export const PATCH = rutaDeMarca<P>(
  async (req, { marca, params }) => Response.json(await cambiarFecha(db(marca), params.id, await leerJson(req))),
  { permitirApagada: true },
);

export const DELETE = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await borrarFecha(db(marca), params.id)), {
  permitirApagada: true,
});
