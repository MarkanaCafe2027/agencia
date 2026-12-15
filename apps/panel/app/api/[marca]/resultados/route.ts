// GET /api/{marca}/resultados?desde&hasta (o ?periodo=7|30|90) (HU-27).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerRango, resultados } from "@/lib/resultados";

export const dynamic = "force-dynamic";

export const GET = rutaDeMarca(async (req, { marca }) => {
  const rango = leerRango(new URL(req.url).searchParams);
  return Response.json(await resultados(db(marca), rango));
});
