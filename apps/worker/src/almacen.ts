// Bucket de la marca para el worker (E2a, D104): sube lo generado y lee las referencias.
// En local habla con el emulador (STORAGE_EMULATOR_HOST, fake-gcs-server); en la nube llega
// con el Paso 11. Cada marca usa solo su bucket: BUCKET, o <marca>-local en local.

import type { Marca } from './tipos.js';

export interface Almacen {
  readonly bucket: string;
  subir(ruta: string, bytes: Buffer, tipo: string): Promise<void>;
  leer(ruta: string): Promise<Buffer>;
}

export class ErrorAlmacen extends Error {
  constructor(public codigo: 'NO_DISPONIBLE' | 'RUTA_INVALIDA' | 'NO_EXISTE' | 'FALLO', mensaje: string) {
    super(mensaje);
    this.name = 'ErrorAlmacen';
  }
}

export function rutaSegura(ruta: string): string {
  if (!ruta || ruta.startsWith('/') || ruta.split('/').some((p) => p === '..' || p === '')) {
    throw new ErrorAlmacen('RUTA_INVALIDA', `Ruta inválida en el bucket: ${ruta}`);
  }
  return ruta;
}

export function almacenEmulador(host: string, bucket: string): Almacen {
  const base = host.replace(/\/$/, '');
  return {
    bucket,
    async subir(ruta, bytes, tipo) {
      const r = await fetch(
        `${base}/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(rutaSegura(ruta))}`,
        { method: 'POST', headers: { 'Content-Type': tipo }, body: new Uint8Array(bytes) },
      );
      if (!r.ok) throw new ErrorAlmacen('FALLO', `El emulador respondió ${r.status} al subir ${ruta}`);
    },
    async leer(ruta) {
      const r = await fetch(`${base}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(rutaSegura(ruta))}?alt=media`);
      if (r.status === 404) throw new ErrorAlmacen('NO_EXISTE', `No existe ${ruta} en ${bucket}`);
      if (!r.ok) throw new ErrorAlmacen('FALLO', `El emulador respondió ${r.status} al leer ${ruta}`);
      return Buffer.from(await r.arrayBuffer());
    },
  };
}

/** Para pruebas: un bucket en memoria. */
export function almacenEnMemoria(bucket = 'prueba'): Almacen & { archivos: Map<string, { bytes: Buffer; tipo: string }> } {
  const archivos = new Map<string, { bytes: Buffer; tipo: string }>();
  return {
    bucket,
    archivos,
    async subir(ruta, bytes, tipo) {
      archivos.set(rutaSegura(ruta), { bytes, tipo });
    },
    async leer(ruta) {
      const a = archivos.get(rutaSegura(ruta));
      if (!a) throw new ErrorAlmacen('NO_EXISTE', `No existe ${ruta} en ${bucket}`);
      return a.bytes;
    },
  };
}

export function almacenDesdeEntorno(marca: Marca, env: NodeJS.ProcessEnv = process.env): Almacen {
  const bucket = env.BUCKET || `${marca}-local`;
  if (env.STORAGE_EMULATOR_HOST) return almacenEmulador(env.STORAGE_EMULATOR_HOST, bucket);
  const noDisponible = async (): Promise<never> => {
    throw new ErrorAlmacen('NO_DISPONIBLE', 'El bucket de la nube se conecta en el Paso 11; en local usa STORAGE_EMULATOR_HOST.');
  };
  return { bucket, subir: noDisponible, leer: noDisponible };
}
