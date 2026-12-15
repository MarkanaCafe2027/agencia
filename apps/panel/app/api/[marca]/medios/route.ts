// HU-29: GET /api/{marca}/medios → una tarjeta por tipo (proveedor, interruptor, límite y gasto del mes).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { listarMedios } from "@/lib/medios";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json({ medios: await listarMedios(db(marca)) }), {
  permitirApagada: true,
});
