// Llamadas a la API desde el navegador. Un error trae el mensaje del formato común.

export class ErrorCliente extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export async function llamarApi<T = unknown>(url: string, metodo: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(url, {
    method: metodo,
    headers: cuerpo === undefined ? undefined : { "content-type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const datos = await r.json().catch(() => null);
  if (!r.ok) {
    throw new ErrorCliente(datos?.error?.codigo ?? "ERROR", datos?.error?.mensaje ?? `Algo falló (${r.status}).`);
  }
  return datos as T;
}
