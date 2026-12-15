// HU-20 paso 3 (y HU-21): POST /api/{marca}/biblioteca/subidas/{id}/confirmar
// { modo: 'foto_subida' | 'foto_tal_cual', nota?, nombre?, programada_para?, red? }.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { confirmarSubida } from "@/lib/subidas";

type P = { marca: string; id: string };

export const POST = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await confirmarSubida(db(marca), marca, params.id, await leerJson(req)), { status: 201 }),
);
