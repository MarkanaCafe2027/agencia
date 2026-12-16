// D172: «Grabar mi voz». PUT guarda la grabación de una línea del guion (el cuerpo es el audio, con
// su Content-Type: audio/webm, audio/mp4, audio/mpeg, audio/wav...); DELETE la borra.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { borrarGrabacion, guardarGrabacion, MAX_BYTES_GRABACION } from "@/lib/grabaciones";
import { ErrorApi } from "@/lib/errores";

type P = { marca: string; id: string; linea: string };

export const PUT = rutaDeMarca<P>(async (req, { marca, params }) => {
  const largo = Number(req.headers.get("content-length") ?? 0);
  if (largo > MAX_BYTES_GRABACION) throw new ErrorApi(400, "AUDIO_GRANDE", "El audio pesa más de 10 MB. Graba solo la línea.");
  const bytes = Buffer.from(await req.arrayBuffer());
  return Response.json(await guardarGrabacion(db(marca), marca, params.id, params.linea, bytes, req.headers.get("content-type")));
});

export const DELETE = rutaDeMarca<P>(async (_req, { marca, params }) => Response.json(await borrarGrabacion(db(marca), marca, params.id, params.linea)));
