// Interfaz común de los generadores de medios (Paso 8.2). El interruptor de medios_config solo
// cambia cuál se usa: el simulado (8.1) y los adaptadores reales (E2b) cumplen lo mismo.

export type TipoMedio = 'imagen' | 'video';
export type FormatoMedio = '1:1' | '4:5' | '9:16';

/** Tamaño en px de cada formato, desde tokens.json (FORMATOS). */
export const PX: Record<FormatoMedio, [number, number]> = {
  '4:5': [1080, 1350],
  '9:16': [1080, 1920],
  '1:1': [1080, 1080],
};

export interface Referencia {
  /** Ruta en el bucket de la marca (marca/..., subidas/...). */
  ruta: string;
  bytes: Buffer;
}

export interface PedidoMedio {
  prompt: string;
  tipo: TipoMedio;
  formato: FormatoMedio;
  /** La imagen del libro de marca o la foto subida que el medio debe respetar. */
  referencia?: Referencia;
  /** Todas las que nombra el prompt, en orden («reference image 1, 2…»); la primera es `referencia` (D166). */
  referencias?: Referencia[];
  /** Solo video. */
  segundos?: number;
}

export interface MedioGenerado {
  bytes: Buffer;
  mime: string;
  costoUsd: number;
}

export interface GeneradorMedios {
  generar(p: PedidoMedio): Promise<MedioGenerado>;
  /**
   * Segundos que el proveedor cobra por un clip de `segundos` (Kling y Runway cobran 5 o 10, Veo
   * de 4 a 8). El presupuesto estima con esto. Sin él, se cobra lo pedido.
   */
  segundosCobrados?(segundos: number): number;
}

/** Lo que un adaptador real sabe de su fila de proveedores_medios. */
export interface DatosProveedor {
  clave: string;
  nombre: string;
  modelo: string;
  secreto: string | null;
  costoUnidad: number | null;
}

export class ErrorMedios extends Error {
  constructor(
    public codigo: 'SIN_ADAPTADOR' | 'LIMITE' | 'FALLO' | 'TIEMPO' | 'SIN_PROMPT' | 'SIN_VOCES' | 'MONTAJE' | 'SIMULADO_EN_LA_NUBE',
    mensaje: string,
    /** El estado HTTP del proveedor, si respondió con error (D168: el 429 espera antes de reintentar). */
    public estadoHttp?: number,
  ) {
    super(mensaje);
    this.name = 'ErrorMedios';
  }
}

/** ¿El proveedor dijo «demasiados pedidos» (HTTP 429)? Entonces conviene esperar antes de reintentar. */
export function esSaturado(e: unknown): boolean {
  return e instanceof ErrorMedios && e.estadoHttp === 429;
}

/**
 * ¿Se acabó la espera sin que el proveedor terminara? Entonces no se reintenta con el mismo: la
 * tarea puede seguir corriendo (y cobrándose) allá, y otro intento igual gasta otra espera entera
 * (D176). Se pasa directo al respaldo.
 */
export function esTiempoAgotado(e: unknown): boolean {
  return e instanceof ErrorMedios && e.codigo === 'TIEMPO';
}

/** Esperas antes de reintentar tras un 429: cada una agrega un intento (D168). */
export const ESPERAS_SATURADO_MS = [30_000, 60_000];

export const esperarMs = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Duración máxima de un video de la marca (CLAUDE.md: de 10 a 15 segundos). */
export const MAX_SEGUNDOS_VIDEO = 15;

export const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};
