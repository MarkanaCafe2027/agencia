// HU-15: GET y POST /api/{marca}/preferencias (Ajustes › Preferencias, D144).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { crearPreferencia, listarPreferencias } from "@/lib/preferencias";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json(await listarPreferencias(db(marca))), { permitirApagada: true });

export const POST = rutaDeMarca(
  async (req, { marca }) => Response.json(await crearPreferencia(db(marca), await leerJson(req)), { status: 201 }),
  { permitirApagada: true },
);
