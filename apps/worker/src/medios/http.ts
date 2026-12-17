// Lo que comparten los adaptadores reales (E2b): pedidos HTTP con tiempo máximo, errores en
// español sin filtrar la clave, descargas con tamaño máximo, consulta de estado hasta que el
// trabajo termina y lectura de la clave desde el entorno.

import { ErrorMedios } from './tipos.js';

export type Fetch = typeof fetch;

/** Lo que un adaptador necesita del mundo exterior. En las pruebas se reemplaza todo. */
export interface EntornoMedios {
  fetch: Fetch;
  env: NodeJS.ProcessEnv;
  /** Espera entre consultas de estado. */
  esperar: (ms: number) => Promise<void>;
  /** Cada cuánto se consulta el estado y cuántas veces como mucho. */
  sondeo: { imagen: { cadaMs: number; veces: number }; video: { cadaMs: number; veces: number } };
}

export function entornoMedios(cambios: Partial<EntornoMedios> = {}): EntornoMedios {
  return {
    fetch: globalThis.fetch,
    env: process.env,
    esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
    // Imágenes: cada 2 s, hasta 2 minutos. Videos: cada 10 s (plan 8.2), hasta 15 minutos (D176:
    // Kling 4.0 en 1080p pasó de 10 minutos con la cola llena).
    sondeo: { imagen: { cadaMs: 2_000, veces: 60 }, video: { cadaMs: 10_000, veces: 90 } },
    ...cambios,
  };
}

/**
 * Nombre de la variable de entorno de un secreto: `markana-flux-key` → `MARKANA_FLUX_KEY`. En
 * Cloud Run se monta con `--update-secrets=MARKANA_FLUX_KEY=markana-flux-key:latest` (13.8).
 */
export function variableDeSecreto(secreto: string): string {
  return secreto.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

export function claveDe(secreto: string | null, env: NodeJS.ProcessEnv, proveedor: string): string {
  if (!secreto) throw new ErrorMedios('SIN_ADAPTADOR', `${proveedor} no tiene secreto en proveedores_medios`);
  const variable = variableDeSecreto(secreto);
  const valor = env[variable]?.trim();
  if (!valor) throw new ErrorMedios('SIN_ADAPTADOR', `Falta la clave de ${proveedor}: la variable ${variable} (secreto ${secreto}) no está definida`);
  return valor;
}

const TIEMPO_PEDIDO_MS = 60_000;
const TIEMPO_DESCARGA_MS = 180_000;

/** Un trozo corto de la respuesta de error, sin la clave por si el proveedor la repite. */
function resumen(texto: string, secretos: string[]): string {
  let t = texto.replace(/\s+/g, ' ').trim();
  for (const s of secretos) if (s) t = t.split(s).join('***');
  return t.length > 200 ? `${t.slice(0, 200)}…` : t;
}

export async function pedirJson<T = any>(
  entorno: EntornoMedios,
  url: string,
  init: RequestInit & { secretos?: string[]; quien: string },
): Promise<T> {
  const { secretos = [], quien, ...resto } = init;
  let r: Response;
  try {
    r = await entorno.fetch(url, { ...resto, signal: AbortSignal.timeout(TIEMPO_PEDIDO_MS) });
  } catch (e) {
    throw new ErrorMedios('FALLO', `${quien} no respondió (${resumen((e as Error).message, secretos)})`);
  }
  const texto = await r.text();
  if (!r.ok) {
    const motivo =
      r.status === 401 || r.status === 403 ? 'la clave no es válida o no tiene permiso'
      : r.status === 402 ? 'no queda saldo en la cuenta'
      : r.status === 429 ? 'demasiados pedidos seguidos'
      : `respondió ${r.status}`;
    throw new ErrorMedios('FALLO', `${quien}: ${motivo} (${resumen(texto, secretos)})`, r.status);
  }
  try {
    return JSON.parse(texto) as T;
  } catch {
    throw new ErrorMedios('FALLO', `${quien} respondió algo que no es JSON (${resumen(texto, secretos)})`);
  }
}

/** Baja el resultado desde la URL que da el proveedor. Solo https y con tamaño máximo. */
export async function descargar(entorno: EntornoMedios, url: string, quien: string, maxBytes: number): Promise<Buffer> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new ErrorMedios('FALLO', `${quien} devolvió una dirección inválida`);
  }
  if (u.protocol !== 'https:') throw new ErrorMedios('FALLO', `${quien} devolvió una dirección que no es https`);
  let r: Response;
  try {
    r = await entorno.fetch(u, { signal: AbortSignal.timeout(TIEMPO_DESCARGA_MS) });
  } catch (e) {
    throw new ErrorMedios('FALLO', `No se pudo bajar el resultado de ${quien} (${(e as Error).message})`);
  }
  if (!r.ok) throw new ErrorMedios('FALLO', `No se pudo bajar el resultado de ${quien}: respondió ${r.status}`);
  const largo = Number(r.headers.get('content-length') ?? 0);
  if (largo > maxBytes) throw new ErrorMedios('FALLO', `El resultado de ${quien} pesa demasiado`);
  const bytes = Buffer.from(await r.arrayBuffer());
  if (bytes.length > maxBytes) throw new ErrorMedios('FALLO', `El resultado de ${quien} pesa demasiado`);
  if (bytes.length === 0) throw new ErrorMedios('FALLO', `${quien} devolvió un archivo vacío`);
  return bytes;
}

export const MAX_IMAGEN = 30 * 1024 * 1024;
export const MAX_VIDEO = 200 * 1024 * 1024;

/**
 * Consulta el estado hasta que `paso` devuelve un resultado. `paso` devuelve undefined mientras el
 * trabajo sigue y lanza un ErrorMedios si el proveedor dice que falló. Si se acaba la espera lanza
 * un ErrorMedios TIEMPO (D176), con el último estado que dio el proveedor si `ultimoEstado` lo sabe.
 */
export async function sondear<T>(
  entorno: EntornoMedios,
  tipo: 'imagen' | 'video',
  quien: string,
  paso: () => Promise<T | undefined>,
  ultimoEstado?: () => string | undefined,
): Promise<T> {
  const { cadaMs, veces } = entorno.sondeo[tipo];
  for (let i = 0; i < veces; i++) {
    await entorno.esperar(cadaMs);
    const r = await paso();
    if (r !== undefined) return r;
  }
  const estado = ultimoEstado?.();
  throw new ErrorMedios('TIEMPO', `${quien} no terminó a tiempo (${Math.round((cadaMs * veces) / 1000)} s)${estado ? `; último estado: ${estado}` : ''}`);
}
