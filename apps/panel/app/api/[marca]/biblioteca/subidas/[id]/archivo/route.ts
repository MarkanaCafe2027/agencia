// HU-20 paso 2 en local: la «URL firmada» de escritura (D119). Solo PUT: no sirve para leer
// el archivo (CA5); un GET responde 405. Vence a los 10 minutos.
import { rutaDeMarca } from "@/lib/api";
import { recibirArchivo } from "@/lib/subidas";

type P = { marca: string; id: string };

export const PUT = rutaDeMarca<P>(async (req, { marca, params }) =>
  Response.json(await recibirArchivo(marca, params.id, new URL(req.url), req.headers.get("content-type"), req.body)),
);
