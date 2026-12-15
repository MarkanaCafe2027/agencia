// F4 (HU-18, Paso 9.2): lo que trae cada fuente de tendencias antes de que el Investigador lo puntúe.

export const FUENTES = ['google_trends', 'tiktok', 'noticias', 'clima'] as const;
export type Fuente = (typeof FUENTES)[number];

export const NOMBRE_FUENTE: Record<Fuente, string> = {
  google_trends: 'Google Trends',
  tiktok: 'TikTok',
  noticias: 'Noticias',
  clima: 'Clima',
};

/** Un tema que trajo una fuente, sin puntuar. */
export interface Candidata {
  fuente: Fuente;
  tema: string;
  detalle: string | null;
  enlace: string | null;
}

export interface Distrito {
  nombre: string;
  latitud: number;
  longitud: number;
}

/** Lo que un lector necesita de afuera; en las pruebas se reemplaza. */
export interface EntornoFuentes {
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
  ahora: () => Date;
  /** Espera entre reintentos (0 en pruebas). */
  esperaMs: number;
}

/** omitida: falta la clave en el entorno; no es un fallo. */
export type EstadoFuente =
  | { fuente: Fuente; estado: 'ok'; filas: number }
  | { fuente: Fuente; estado: 'fallo'; error: string }
  | { fuente: Fuente; estado: 'omitida'; motivo: string };

export class ErrorFuente extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorFuente';
  }
}

export const recortar = (texto: string, max: number) => (texto.length > max ? `${texto.slice(0, max - 1).trimEnd()}…` : texto);
