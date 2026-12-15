// HU-12 (Paso 9.4, D143). GET /api/{marca}/piezas/{id}/feedback: ronda, casillas que aplican y
// precios para el costo estimado. POST con { texto, cambiar, alternativas }: guarda el feedback,
// deja la pieza en «rehaciendo» y lanza el rehacer del worker. Responde 202.
import { pedirAlternativas, datosFeedback } from "@/lib/alternativas";
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

type P = { marca: string; id: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await datosFeedback(db(marca), params.id)));

export const POST = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await pedirAlternativas(db(marca), marca, params.id, await leerJson(req)), { status: 202 }),
);
