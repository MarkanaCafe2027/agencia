// HU-19: PATCH y DELETE /api/{marca}/temas-vetados/{id}.
import { rutaDeMarca } from "@/lib/api";
import { borrarTema, cambiarTema } from "@/lib/contexto";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

type P = { marca: string; id: string };

export const PATCH = rutaDeMarca<P>(
  async (req, { marca, params }) => Response.json(await cambiarTema(db(marca), params.id, await leerJson(req))),
  { permitirApagada: true },
);

export const DELETE = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await borrarTema(db(marca), params.id)), {
  permitirApagada: true,
});
