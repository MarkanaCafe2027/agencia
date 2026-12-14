// Cualquier /api/{marca}/... que todavía no existe: responde con el formato común.
// Primero valida acceso y marca (404 MARCA_DESCONOCIDA, 423 MARCA_APAGADA), luego 404 NO_EXISTE.
import { rutaDeMarca } from "@/lib/api";
import { respuestaError } from "@/lib/errores";

const noExiste = rutaDeMarca<{ marca: string; resto: string[] }>(async (req) =>
  respuestaError(404, "NO_EXISTE", `No existe ${new URL(req.url).pathname}.`),
);

export { noExiste as GET, noExiste as POST, noExiste as PUT, noExiste as PATCH, noExiste as DELETE };
