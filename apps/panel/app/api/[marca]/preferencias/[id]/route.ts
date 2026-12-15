// HU-15: PATCH y DELETE /api/{marca}/preferencias/{id}.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { borrarPreferencia, cambiarPreferencia } from "@/lib/preferencias";

type P = { marca: string; id: string };

export const PATCH = rutaDeMarca<P>(
  async (req, { marca, params }) => Response.json(await cambiarPreferencia(db(marca), params.id, await leerJson(req))),
  { permitirApagada: true },
);

export const DELETE = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await borrarPreferencia(db(marca), params.id)), {
  permitirApagada: true,
});
