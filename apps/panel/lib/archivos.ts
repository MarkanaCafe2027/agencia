// Archivos del bucket de cada marca. En local (ALMACENAMIENTO=emulador) el panel los lee del
// emulador y los sirve por su propia ruta, porque el emulador no firma URLs (plan, 2.3). En la
// nube se usarán URLs firmadas (Paso 13). Cada marca tiene su bucket: nunca se cruzan (D80).

import { ErrorApi } from "./errores";
import type { Marca } from "./marcas";

const TIPOS: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  mov: "video/quicktime",
};

export function extensionDe(ruta: string): string {
  const m = /\.([a-z0-9]{2,5})$/i.exec(ruta);
  return m ? m[1].toLowerCase() : "bin";
}

export function tipoDe(ruta: string): string {
  return TIPOS[extensionDe(ruta)] ?? "application/octet-stream";
}

export function esVideo(ruta: string | null): boolean {
  return !!ruta && tipoDe(ruta).startsWith("video/");
}

/** BUCKET_MARKANA / BUCKET_CONSULTORA; en local, markana-local y consultora-local. */
export function bucketDe(marca: Marca): string {
  return process.env[`BUCKET_${marca.toUpperCase()}`] || `${marca}-local`;
}

/** Ruta del archivo dentro del bucket: sin barras al inicio ni «..». */
function rutaSegura(ruta: string): string {
  const r = ruta.replace(/^gs:\/\/[^/]+\//, "").replace(/^\/+/, "");
  if (!r || r.split("/").some((parte) => parte === ".." || parte === "")) {
    throw new ErrorApi(404, "ARCHIVO_NO_EXISTE", "El archivo de esta pieza no existe.");
  }
  return r;
}

/** Lee un archivo del bucket de la marca. */
export async function leerArchivo(marca: Marca, ruta: string): Promise<{ cuerpo: ReadableStream<Uint8Array>; tipo: string; largo: string | null }> {
  if (process.env.ALMACENAMIENTO !== "emulador") {
    throw new ErrorApi(501, "NO_DISPONIBLE", "Las descargas en la nube usan URLs firmadas y llegan en el Paso 13.");
  }
  const host = process.env.STORAGE_EMULATOR_HOST || "http://localhost:4443";
  const url = `${host}/storage/v1/b/${encodeURIComponent(bucketDe(marca))}/o/${encodeURIComponent(rutaSegura(ruta))}?alt=media`;
  let r: Response;
  try {
    r = await fetch(url, { cache: "no-store" });
  } catch {
    throw new ErrorApi(502, "ALMACENAMIENTO_CAIDO", "No pude leer el archivo: el almacenamiento no responde.");
  }
  if (r.status === 404) throw new ErrorApi(404, "ARCHIVO_NO_EXISTE", "El archivo de esta pieza no existe.");
  if (!r.ok || !r.body) throw new ErrorApi(502, "ALMACENAMIENTO_CAIDO", `El almacenamiento respondió ${r.status}.`);
  return { cuerpo: r.body, tipo: tipoDe(ruta), largo: r.headers.get("content-length") };
}
