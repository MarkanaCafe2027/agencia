// GET /api/{marca}/paquetes/{id}/descarga (HU-25): el archivo del paquete con su nombre
// markana_AAAAMMDD_HHMM_red.ext y Content-Disposition: attachment. Con ?ver=1 va «inline»,
// para la vista previa. En local lo sirve el panel desde el emulador; en la nube, URL firmada (Paso 13).
import { rutaDeMarca } from "@/lib/api";
import { leerArchivo } from "@/lib/archivos";
import { db } from "@/lib/db";
import { paqueteParaDescarga } from "@/lib/paquetes";

export const dynamic = "force-dynamic";

export const GET = rutaDeMarca<{ marca: string; id: string }>(async (req, { marca, params }) => {
  const { archivo, nombre } = await paqueteParaDescarga(db(marca), marca, params.id);
  const { cuerpo, tipo, largo } = await leerArchivo(marca, archivo);
  const ver = new URL(req.url).searchParams.get("ver") === "1";
  const cabeceras: Record<string, string> = {
    "content-type": tipo,
    "content-disposition": `${ver ? "inline" : "attachment"}; filename="${nombre}"`,
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
  };
  if (largo) cabeceras["content-length"] = largo;
  return new Response(cuerpo, { headers: cabeceras });
});
