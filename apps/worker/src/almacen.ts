// Bucket de la marca para el worker (E2a, D104): sube lo generado y lee las referencias.
// En local habla con el emulador (STORAGE_EMULATOR_HOST, fake-gcs-server). En la nube
// (ALMACENAMIENTO=gcs) usa la misma API JSON de Cloud Storage con el token de su cuenta de
// servicio (D148). Cada marca usa solo su bucket: BUCKET, o <marca>-local en local.

import { tokenDeMetadatos, type Fetch } from './google.js';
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

/**
 * Bucket por la API JSON de Cloud Storage. `token` falta en el emulador, que no pide
 * autenticación; en la nube da el token de la cuenta de servicio.
 */
export function almacenJson(
  base: string,
  bucket: string,
  opciones: { token?: () => Promise<string>; fetch?: Fetch; donde?: string } = {},
): Almacen {
  const raiz = base.replace(/\/$/, '');
  const pedir = opciones.fetch ?? fetch;
  const donde = opciones.donde ?? 'El almacenamiento';
  const cabeceras = async (extra: Record<string, string> = {}) =>
    opciones.token ? { ...extra, Authorization: `Bearer ${await opciones.token()}` } : extra;
  return {
    bucket,
    async subir(ruta, bytes, tipo) {
      const r = await pedir(
        `${raiz}/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(rutaSegura(ruta))}`,
        { method: 'POST', headers: await cabeceras({ 'Content-Type': tipo }), body: new Uint8Array(bytes) },
      );
      if (!r.ok) throw new ErrorAlmacen('FALLO', `${donde} respondió ${r.status} al subir ${ruta}`);
    },
    async leer(ruta) {
      const r = await pedir(`${raiz}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(rutaSegura(ruta))}?alt=media`, {
        headers: await cabeceras(),
      });
      if (r.status === 404) throw new ErrorAlmacen('NO_EXISTE', `No existe ${ruta} en ${bucket}`);
      if (!r.ok) throw new ErrorAlmacen('FALLO', `${donde} respondió ${r.status} al leer ${ruta}`);
      return Buffer.from(await r.arrayBuffer());
    },
  };
}

export function almacenEmulador(host: string, bucket: string): Almacen {
  return almacenJson(host, bucket, { donde: 'El emulador' });
}

/** Cloud Storage real, con el token de la cuenta de servicio del trabajo (D148). */
export function almacenGcs(bucket: string, fetchFn: Fetch = fetch): Almacen {
  return almacenJson('https://storage.googleapis.com', bucket, {
    token: tokenDeMetadatos(fetchFn),
    fetch: fetchFn,
    donde: 'Cloud Storage',
  });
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

export function almacenDesdeEntorno(marca: Marca, env: NodeJS.ProcessEnv = process.env, fetchFn: Fetch = fetch): Almacen {
  if (env.STORAGE_EMULATOR_HOST) return almacenEmulador(env.STORAGE_EMULATOR_HOST, env.BUCKET || `${marca}-local`);
  if (env.ALMACENAMIENTO === 'gcs') {
    // En la nube el bucket es siempre el de la marca: PROYECTO-<marca> (11.6).
    if (!env.BUCKET?.endsWith(`-${marca}`)) {
      throw new ErrorAlmacen('NO_DISPONIBLE', `BUCKET debe ser el bucket de ${marca} (termina en -${marca}).`);
    }
    return almacenGcs(env.BUCKET, fetchFn);
  }
  const noDisponible = async (): Promise<never> => {
    throw new ErrorAlmacen('NO_DISPONIBLE', 'Falta el almacenamiento: en local usa STORAGE_EMULATOR_HOST y en la nube ALMACENAMIENTO=gcs con BUCKET.');
  };
  return { bucket: env.BUCKET || `${marca}-local`, subir: noDisponible, leer: noDisponible };
}
