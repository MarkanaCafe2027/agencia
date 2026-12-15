// HU-22: GET /api/{marca}/biblioteca/{id} (detalle y piezas que lo usan) y PATCH { archivada }.
import { rutaDeMarca } from "@/lib/api";
import { archivar, detalleBiblioteca } from "@/lib/biblioteca";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";

type P = { marca: string; id: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await detalleBiblioteca(db(marca), params.id)));

export const PATCH = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await archivar(db(marca), params.id, await leerJson(req))),
);
