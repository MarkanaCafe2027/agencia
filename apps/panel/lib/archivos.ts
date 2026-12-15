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
  vtt: "text/vtt; charset=utf-8",
  wav: "audio/wav",
  mp3: "audio/mpeg",
};

export function extensionDe(ruta: string): string {
  const m = /\.([a-z0-9]{2,5})$/i.exec(ruta);
  return m ? m[1].toLowerCase() : "bin";
}

export function tipoDe(ruta: string): string {
  return TIPOS[extensionDe(ruta)] ?? "application/octet-stream";
}

export function esAudio(ruta: string | null): boolean {
  return !!ruta && tipoDe(ruta).startsWith("audio/");
}

export function esVideo(ruta: string | null): boolean {
  return !!ruta && tipoDe(ruta).startsWith("video/");
}

/** BUCKET_MARKANA / BUCKET_CONSULTORA; en local, markana-local y consultora-local. */
export function bucketDe(marca: Marca): string {
  return process.env[`BUCKET_${marca.toUpperCase()}`] || `${marca}-local`;
}

/** Ruta del archivo dentro del bucket: sin barras al inicio ni «..». */
export function rutaSegura(ruta: string): string {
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

// ── Escritura y borrado (Biblioteca, E2d) ──
// El panel escribe en el bucket de su marca: fotos subidas, su miniatura y los pendientes de la
// subida local (D119). Las rutas de lectura de arriba siguen sirviendo para mostrarlas.

export interface AlmacenPanel {
  leer(ruta: string): Promise<Buffer>;
  escribir(ruta: string, bytes: Buffer, tipo: string): Promise<void>;
  borrar(ruta: string): Promise<void>;
}

/** Bucket de la marca en el emulador (ALMACENAMIENTO=emulador). En la nube, Paso 13. */
export function almacenDe(marca: Marca): AlmacenPanel {
  const noDisponible = async (): Promise<never> => {
    throw new ErrorApi(501, "NO_DISPONIBLE", "El bucket de la nube se conecta en el Paso 13.");
  };
  if (process.env.ALMACENAMIENTO !== "emulador") return { leer: noDisponible, escribir: noDisponible, borrar: noDisponible };
  const host = (process.env.STORAGE_EMULATOR_HOST || "http://localhost:4443").replace(/\/$/, "");
  const bucket = encodeURIComponent(bucketDe(marca));
  const pedir = async (url: string, init?: RequestInit) => {
    try {
      return await fetch(url, { cache: "no-store", ...init });
    } catch {
      throw new ErrorApi(502, "ALMACENAMIENTO_CAIDO", "El almacenamiento no responde.");
    }
  };
  return {
    async leer(ruta) {
      const r = await pedir(`${host}/storage/v1/b/${bucket}/o/${encodeURIComponent(rutaSegura(ruta))}?alt=media`);
      if (r.status === 404) throw new ErrorApi(404, "ARCHIVO_NO_EXISTE", "El archivo no existe.");
      if (!r.ok) throw new ErrorApi(502, "ALMACENAMIENTO_CAIDO", `El almacenamiento respondió ${r.status}.`);
      return Buffer.from(await r.arrayBuffer());
    },
    async escribir(ruta, bytes, tipo) {
      const r = await pedir(
        `${host}/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(rutaSegura(ruta))}`,
        { method: "POST", headers: { "content-type": tipo }, body: new Uint8Array(bytes) },
      );
      if (!r.ok) throw new ErrorApi(502, "ALMACENAMIENTO_CAIDO", `El almacenamiento respondió ${r.status} al guardar.`);
    },
    async borrar(ruta) {
      const r = await pedir(`${host}/storage/v1/b/${bucket}/o/${encodeURIComponent(rutaSegura(ruta))}`, { method: "DELETE" });
      if (!r.ok && r.status !== 404) throw new ErrorApi(502, "ALMACENAMIENTO_CAIDO", `El almacenamiento respondió ${r.status} al borrar.`);
    },
  };
}

/** Para pruebas: un bucket en memoria. */
export function almacenEnMemoria(): AlmacenPanel & { archivos: Map<string, { bytes: Buffer; tipo: string }> } {
  const archivos = new Map<string, { bytes: Buffer; tipo: string }>();
  return {
    archivos,
    async leer(ruta) {
      const a = archivos.get(rutaSegura(ruta));
      if (!a) throw new ErrorApi(404, "ARCHIVO_NO_EXISTE", "El archivo no existe.");
      return a.bytes;
    },
    async escribir(ruta, bytes, tipo) {
      archivos.set(rutaSegura(ruta), { bytes, tipo });
    },
    async borrar(ruta) {
      archivos.delete(rutaSegura(ruta));
    },
  };
}
