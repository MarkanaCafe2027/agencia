// Token de la cuenta de servicio del panel en Cloud Run (sa-panel). Lo da el servidor de
// metadatos: ninguna clave en el código ni en variables (D148). Se guarda hasta un minuto
// antes de vencer.

import { ErrorApi } from "./errores";

const METADATOS = "http://metadata.google.internal/computeMetadata/v1";

type Fetch = typeof fetch;

let guardado: { valor: string; vence: number } | undefined;

export async function tokenGoogle(fetchFn: Fetch = fetch): Promise<string> {
  if (guardado && guardado.vence > Date.now()) return guardado.valor;
  let r: Response;
  try {
    r = await fetchFn(`${METADATOS}/instance/service-accounts/default/token`, {
      headers: { "Metadata-Flavor": "Google" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ErrorApi(500, "SIN_CUENTA_GOOGLE", "No hay cuenta de servicio de Google: esto solo funciona en la nube.");
  }
  if (!r.ok) throw new ErrorApi(500, "SIN_CUENTA_GOOGLE", `El servidor de metadatos respondió ${r.status}.`);
  const j = (await r.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new ErrorApi(500, "SIN_CUENTA_GOOGLE", "El servidor de metadatos no entregó un token.");
  guardado = { valor: j.access_token, vence: Date.now() + (Number(j.expires_in ?? 0) - 60) * 1000 };
  return guardado.valor;
}

/** Solo para pruebas. */
export function olvidarToken() {
  guardado = undefined;
}
