// HU-22: el archivo de un elemento de la Biblioteca. ?tam=mini da una miniatura de 400 px
// (la guardada de las fotos subidas o una hecha al vuelo para el libro de marca y lo generado);
// sin tam, el archivo original (imagen grande o video para el reproductor).
import { rutaDeMarca } from "@/lib/api";
import { leerArchivo } from "@/lib/archivos";
import { miniaturaDe, rutasDe } from "@/lib/biblioteca-archivos";
import { db } from "@/lib/db";

type P = { marca: string; id: string };
const CACHE = "private, max-age=300";

export const GET = rutaDeMarca<P>(async (req, { marca, params }) => {
  const { archivo, miniatura } = await rutasDe(db(marca), params.id);
  if (new URL(req.url).searchParams.get("tam") === "mini") {
    const { bytes, tipo } = await miniaturaDe(marca, archivo, miniatura);
    return new Response(new Uint8Array(bytes), { headers: { "content-type": tipo, "cache-control": CACHE } });
  }
  const { cuerpo, tipo, largo } = await leerArchivo(marca, archivo);
  const cabeceras: Record<string, string> = { "content-type": tipo, "cache-control": CACHE };
  if (largo) cabeceras["content-length"] = largo;
  return new Response(cuerpo, { headers: cabeceras });
});
