// HU-32: GET /api/{marca}/agencia?ejecucion={id}: la foto de la vista (agentes, ejecución y pasos).
import { fotoAgencia } from "@/lib/agencia";
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";

export const GET = rutaDeMarca(async (req, { marca }) => {
  const ejecucion = new URL(req.url).searchParams.get("ejecucion");
  return Response.json(await fotoAgencia(db(marca), ejecucion), { headers: { "cache-control": "no-store" } });
});
