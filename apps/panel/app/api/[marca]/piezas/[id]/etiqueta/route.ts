// POST /api/{marca}/piezas/{id}/etiqueta { activa } (HU-23): solo en piezas con la foto tal cual.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { cambiarEtiqueta } from "@/lib/medios-pieza";

type P = { marca: string; id: string };

export const POST = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await cambiarEtiqueta(db(marca), params.id, await leerJson(req))),
);
