// D170: «Mis voces». GET lista las voces guardadas con su nombre; POST { proveedor, voz_id, nombre,
// nota? } guarda una. Funciona con la marca apagada (Ajustes sí se usa, D150).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { crearGuardada, listarGuardadas } from "@/lib/voces-guardadas";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json({ guardadas: await listarGuardadas(db(marca)) }), {
  permitirApagada: true,
});

export const POST = rutaDeMarca(async (req, { marca }) => Response.json(await crearGuardada(db(marca), await leerJson(req)), { status: 201 }), {
  permitirApagada: true,
});
