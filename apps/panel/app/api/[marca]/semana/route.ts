// HU-06: GET /api/{marca}/semana?desde=AAAA-MM-DD&red=&estado=
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerFiltros, semana, semanaActual } from "@/lib/piezas";

export const GET = rutaDeMarca(async (req, { marca }) => {
  const p = new URL(req.url).searchParams;
  return Response.json(await semana(db(marca), p.get("desde") ?? semanaActual(), leerFiltros(p)));
});
