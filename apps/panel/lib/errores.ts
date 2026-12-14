// Formato de error común: { "error": { "codigo", "mensaje" } }.
// 400 validación, 403 sin acceso, 404 no existe, 409 estado, 423 marca apagada, 500 interno.

export class ErrorApi extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorApi";
  }
}

export function respuestaError(estado: number, codigo: string, mensaje: string): Response {
  return Response.json({ error: { codigo, mensaje } }, { status: estado });
}

export function respuestaDesdeError(e: unknown): Response {
  if (e instanceof ErrorApi) return respuestaError(e.estado, e.codigo, e.message);
  console.error(e);
  return respuestaError(500, "ERROR_INTERNO", "Algo falló en el servidor. Revisa el Registro.");
}

/** Lee el cuerpo JSON de una petición (vacío = {}). 400 JSON_INVALIDO si no es un objeto. */
export async function leerJson(req: Request): Promise<Record<string, unknown>> {
  const texto = await req.text();
  if (!texto.trim()) return {};
  try {
    const v = JSON.parse(texto);
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
  } catch {}
  throw new ErrorApi(400, "JSON_INVALIDO", "El cuerpo debe ser un objeto JSON.");
}
