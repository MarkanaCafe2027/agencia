// GET /api/{marca}/paquetes?desde&hasta (HU-25): paquetes para publicar a mano, vencidos primero.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { listarPaquetes, rangoPaquetes } from "@/lib/paquetes";

export const dynamic = "force-dynamic";

export const GET = rutaDeMarca(async (req, { marca }) => {
  const ahora = new Date();
  const rango = rangoPaquetes(new URL(req.url).searchParams, ahora);
  return Response.json({ ...rango, paquetes: await listarPaquetes(db(marca), marca, rango, ahora) });
});
