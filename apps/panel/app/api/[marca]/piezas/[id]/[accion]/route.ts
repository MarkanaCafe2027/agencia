// POST /api/{marca}/piezas/{id}/aprobar | volver-a-borrador | descartar | recuperar (HU-08 y HU-11)
// | reintentar | a-paquete (HU-24) | publicada-manual (HU-25, con { enlace } opcional).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { ErrorApi, leerJson } from "@/lib/errores";
import { aPaquete, aprobar, descartar, publicadaManual, recuperar, reintentar, volverABorrador } from "@/lib/piezas";

type P = { marca: string; id: string; accion: string };

export const POST = rutaDeMarca<P>(async (req, { marca, params }) => {
  const pool = db(marca);
  const cuerpo = await leerJson(req);
  switch (params.accion) {
    case "aprobar":
      return Response.json(await aprobar(pool, params.id, cuerpo));
    case "volver-a-borrador":
      return Response.json(await volverABorrador(pool, params.id));
    case "descartar":
      return Response.json(await descartar(pool, params.id, cuerpo));
    case "recuperar":
      return Response.json(await recuperar(pool, params.id));
    case "reintentar":
      return Response.json(await reintentar(pool, params.id));
    case "a-paquete":
      return Response.json(await aPaquete(pool, params.id));
    case "publicada-manual":
      return Response.json(await publicadaManual(pool, params.id, cuerpo));
    default:
      throw new ErrorApi(404, "NO_EXISTE", `La acción "${params.accion}" no existe.`);
  }
});
