// Token de la cuenta de servicio en Google Cloud (Cloud Run Jobs). Lo entrega el servidor de
// metadatos: no hay claves en el código ni en variables (D148). Se guarda hasta un minuto antes
// de vencer.

export const METADATOS = 'http://metadata.google.internal/computeMetadata/v1';

export type Fetch = typeof fetch;

export function tokenDeMetadatos(fetchFn: Fetch = fetch): () => Promise<string> {
  let guardado: { valor: string; vence: number } | undefined;
  return async () => {
    if (guardado && guardado.vence > Date.now()) return guardado.valor;
    let r: Response;
    try {
      r = await fetchFn(`${METADATOS}/instance/service-accounts/default/token`, {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new Error('No hay servidor de metadatos de Google: el token solo existe en Google Cloud.');
    }
    if (!r.ok) throw new Error(`El servidor de metadatos respondió ${r.status} al pedir el token.`);
    const j = (await r.json()) as { access_token?: string; expires_in?: number };
    if (!j.access_token) throw new Error('El servidor de metadatos no entregó un token.');
    guardado = { valor: j.access_token, vence: Date.now() + (Number(j.expires_in ?? 0) - 60) * 1000 };
    return guardado.valor;
  };
}
