// HU-33: GET /api/{marca}/registro?desde&hasta&tipo&estado&agente&pagina
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerFiltrosRegistro, listarRegistro } from "@/lib/registro";

export const GET = rutaDeMarca(async (req, { marca }) =>
  Response.json(await listarRegistro(db(marca), leerFiltrosRegistro(new URL(req.url).searchParams))),
);
