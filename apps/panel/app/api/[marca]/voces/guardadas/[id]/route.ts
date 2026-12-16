// D170: «Mis voces». PATCH { nombre?, nota? } la renombra; DELETE la borra si ningún papel la usa.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { borrarGuardada, cambiarGuardada } from "@/lib/voces-guardadas";

type P = { marca: string; id: string };

export const PATCH = rutaDeMarca<P>(async (req, { marca, params }) => Response.json(await cambiarGuardada(db(marca), params.id, await leerJson(req))), {
  permitirApagada: true,
});

export const DELETE = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await borrarGuardada(db(marca), params.id)), {
  permitirApagada: true,
});
