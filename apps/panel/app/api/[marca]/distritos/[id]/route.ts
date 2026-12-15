// HU-16: PATCH y DELETE /api/{marca}/distritos/{id}. Si una fecha clave lo usa, DELETE lo desactiva.
import { rutaDeMarca } from "@/lib/api";
import { borrarDistrito, cambiarDistrito } from "@/lib/contexto";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

type P = { marca: string; id: string };

export const PATCH = rutaDeMarca<P>(
  async (req, { marca, params }) => Response.json(await cambiarDistrito(db(marca), params.id, await leerJson(req))),
  { permitirApagada: true },
);

export const DELETE = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await borrarDistrito(db(marca), params.id)), {
  permitirApagada: true,
});
