// POST /api/{marca}/piezas/{id}/montaje { parte: voz | musica | montaje } (E3b, D135):
// Otra voz, Otra música o Volver a montar. Responde 202: el worker avisa cuando termina.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { pedirMontaje } from "@/lib/medios-pieza";

type P = { marca: string; id: string };

export const POST = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await pedirMontaje(db(marca), marca, params.id, await leerJson(req)), { status: 202 }),
);
