// Quién entró y qué marcas puede elegir (para el selector).
import { correoDe } from "@/lib/auth";
import { respuestaDesdeError } from "@/lib/errores";
import { resumenMarcas } from "@/lib/marca-datos";

export async function GET(req: Request) {
  try {
    const correo = await correoDe(req.headers);
    return Response.json({ correo, marcas: await resumenMarcas() });
  } catch (e) {
    return respuestaDesdeError(e);
  }
}
