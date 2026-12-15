// HU-18: GET /api/{marca}/tendencias?semana=AAAA-MM-DD (D145).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { listarTendencias } from "@/lib/tendencias";

export const GET = rutaDeMarca(async (req, { marca }) =>
  Response.json(await listarTendencias(db(marca), new URL(req.url).searchParams.get("semana"))),
);
