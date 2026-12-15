// GET /api/{marca}/piezas/{id}/medios (HU-23): URLs firmadas de 15 minutos, subtítulos y montaje.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { mediosDePieza } from "@/lib/medios-pieza";

type P = { marca: string; id: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) =>
  Response.json(await mediosDePieza(db(marca), marca, params.id), { headers: { "cache-control": "no-store" } }),
);
