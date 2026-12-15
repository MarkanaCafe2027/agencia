// HU-22: GET /api/{marca}/biblioteca?origen=&tipo=&mes=&pagina= (de a 40).
import { rutaDeMarca } from "@/lib/api";
import { leerConsulta, listarBiblioteca } from "@/lib/biblioteca";
import { db } from "@/lib/db";

export const GET = rutaDeMarca(async (req, { marca }) =>
  Response.json(await listarBiblioteca(db(marca), leerConsulta(new URL(req.url).searchParams))),
);
