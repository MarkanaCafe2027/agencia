// HU-29: PATCH /api/{marca}/medios/{tipo} con { proveedor, respaldo, activo, limite_usd }. Usa usar_proveedor.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { cambiarMedio } from "@/lib/medios";

type P = { marca: string; tipo: string };

export const PATCH = rutaDeMarca<P>(
  async (req, { marca, params }) => Response.json(await cambiarMedio(db(marca), params.tipo, await leerJson(req))),
  { permitirApagada: true },
);
