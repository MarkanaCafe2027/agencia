// HU-26: GET /api/{marca}/avisos?no_leidos=true
import { rutaDeMarca } from "@/lib/api";
import { listarAvisos } from "@/lib/avisos";
import { db } from "@/lib/db";

export const GET = rutaDeMarca(async (req, { marca }) => {
  const soloNoLeidos = new URL(req.url).searchParams.get("no_leidos") === "true";
  return Response.json(await listarAvisos(db(marca), marca, soloNoLeidos), { headers: { "cache-control": "no-store" } });
});
