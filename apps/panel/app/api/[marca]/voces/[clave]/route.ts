// PATCH /api/{marca}/voces/{clave} { proveedor, voz_id, estilo? } (HU-31): usa usar_voz. Funciona con la
// marca apagada (HU-34, D150).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { cambiarVoz } from "@/lib/voces";

type P = { marca: string; clave: string };

export const PATCH = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await cambiarVoz(db(marca), marca, params.clave, await leerJson(req))),
  { permitirApagada: true },
);
