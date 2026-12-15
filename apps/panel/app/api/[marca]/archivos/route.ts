// GET /api/{marca}/archivos?ruta=&expira=&firma= · lectura de un archivo con URL firmada de
// 15 minutos (HU-23 CA4, D137). Solo lee, y solo del bucket de la marca de la ruta.
import { rutaDeMarca } from "@/lib/api";
import { leerArchivo } from "@/lib/archivos";
import { verificarUrl } from "@/lib/firmas";

export const GET = rutaDeMarca(async (req, { marca }) => {
  const { ruta, segundos } = verificarUrl(marca, new URL(req.url));
  const { cuerpo, tipo, largo } = await leerArchivo(marca, ruta);
  // El navegador no la guarda más allá de lo que le queda a la firma.
  const cabeceras: Record<string, string> = { "content-type": tipo, "cache-control": `private, max-age=${Math.min(segundos, 300)}` };
  if (largo) cabeceras["content-length"] = largo;
  return new Response(cuerpo, { headers: cabeceras });
});
