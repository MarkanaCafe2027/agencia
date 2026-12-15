// Reglas de la subida de fotos (HU-20) que usan el servidor y el navegador por igual:
// el navegador rechaza antes de subir (CA2 y CA3) y el servidor vuelve a comprobarlo.

export const MAX_BYTES = 20 * 1024 * 1024;
export const TIPOS_SUBIDA = ["image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"] as const;
export const ACEPTAR = "image/jpeg,image/png,image/heic,image/heif,image/webp,.heic,.heif";
export const MENSAJE_TIPO = "Solo imágenes JPG, PNG, HEIC o WEBP";
export const MENSAJE_TAMANO = "La foto pesa más de 20 MB, el máximo. Elige una más liviana.";
export const MAX_NOTA = 200;
export const LADO_CORTO_MIN = 1080;

/** Tipo de la foto: el que manda el navegador o, si viene vacío (pasa con HEIC), por la extensión. */
export function tipoDeSubida(nombre: string, tipo: string): string | null {
  const t = tipo.trim().toLowerCase();
  if ((TIPOS_SUBIDA as readonly string[]).includes(t)) return t === "image/heif" ? "image/heic" : t;
  if (t) return null;
  const ext = /\.([a-z0-9]+)$/i.exec(nombre)?.[1]?.toLowerCase();
  const porExtension: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heic", webp: "image/webp" };
  return (ext && porExtension[ext]) || null;
}

/** Lo que el navegador revisa antes de subir. null = se puede subir. */
export function problemaDeArchivo(nombre: string, tipo: string, tamano: number): string | null {
  if (!tipoDeSubida(nombre, tipo)) return MENSAJE_TIPO;
  if (tamano > MAX_BYTES) return MENSAJE_TAMANO;
  return null;
}
