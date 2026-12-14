// Envoltorio de las rutas /api/{marca}/...: valida el acceso (defensa en profundidad,
// aunque proxy.ts ya lo hizo), la marca y si está apagada, y responde errores con el formato común.

import { correoDe } from "./auth";
import { ErrorApi, respuestaDesdeError } from "./errores";
import { exigirActiva } from "./marca-datos";
import { esMarca, type Marca } from "./marcas";

interface Contexto<P> {
  marca: Marca;
  correo: string;
  params: P;
}

export function rutaDeMarca<P extends { marca: string } = { marca: string }>(
  manejar: (req: Request, ctx: Contexto<P>) => Promise<Response>,
  opciones: { permitirApagada?: boolean } = {},
) {
  return async (req: Request, { params }: { params: Promise<P> }): Promise<Response> => {
    try {
      const correo = await correoDe(req.headers);
      const todos = await params;
      const { marca } = todos;
      if (!esMarca(marca)) throw new ErrorApi(404, "MARCA_DESCONOCIDA", `No existe la marca "${marca}".`);
      if (!opciones.permitirApagada) await exigirActiva(marca);
      return await manejar(req, { marca, correo, params: todos });
    } catch (e) {
      return respuestaDesdeError(e);
    }
  };
}
