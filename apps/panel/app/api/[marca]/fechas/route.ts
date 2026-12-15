// HU-17: GET /api/{marca}/fechas?desde&hasta y POST (Ajustes › Calendario).
import { rutaDeMarca } from "@/lib/api";
import { crearFecha, listarFechas } from "@/lib/contexto";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

export const GET = rutaDeMarca(
  async (req, { marca }) => {
    const u = new URL(req.url).searchParams;
    return Response.json(await listarFechas(db(marca), u.get("desde") ?? "", u.get("hasta") ?? ""));
  },
  { permitirApagada: true },
);

export const POST = rutaDeMarca(
  async (req, { marca }) => Response.json(await crearFecha(db(marca), await leerJson(req)), { status: 201 }),
  { permitirApagada: true },
);
