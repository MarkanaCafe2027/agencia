// Envoltorio de las rutas /api/{marca}/...: valida el acceso (defensa en profundidad,
// aunque proxy.ts ya lo hizo), la marca y si está apagada, y responde errores con el formato común.

import { correoDe } from "./auth";
import { ErrorApi, respuestaDesdeError } from "./errores";
import { exigirActiva } from "./marca-datos";
import { esMarca, type Marca } from "./marcas";

interface Contexto {
  marca: Marca;
  correo: string;
}

export function rutaDeMarca<P extends { marca: string }>(
  manejar: (req: Request, ctx: Contexto) => Promise<Response>,
  opciones: { permitirApagada?: boolean } = {},
) {
  return async (req: Request, { params }: { params: Promise<P> }): Promise<Response> => {
    try {
      const correo = await correoDe(req.headers);
      const { marca } = await params;
      if (!esMarca(marca)) throw new ErrorApi(404, "MARCA_DESCONOCIDA", `No existe la marca "${marca}".`);
      if (!opciones.permitirApagada) await exigirActiva(marca);
      return await manejar(req, { marca, correo });
    } catch (e) {
      return respuestaDesdeError(e);
    }
  };
}
