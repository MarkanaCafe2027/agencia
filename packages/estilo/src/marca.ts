// Colores y letras del libro de marca de Markana (D91). La única fuente es tokens.json, copia
// exacta de markana_marca/tokens.json (una prueba lo comprueba). El panel, el simulador de
// imágenes y los subtítulos toman de aquí sus colores: en el resto del código no se escribe
// ningún hex a mano (otra prueba lo comprueba).

import tokens from './tokens.json' with { type: 'json' };

export const TOKENS = tokens;

/** Los 7 colores del libro, por nombre. */
export const COLOR = {
  verdeMarkana: tokens.colores.verde_markana.hex,
  verdeOscuro: tokens.colores.verde_oscuro.hex,
  negro: tokens.colores.negro.hex,
  blanco: tokens.colores.blanco.hex,
  verdeMenta: tokens.colores.verde_menta.hex,
  mentaClaro: tokens.colores.menta_claro.hex,
  celeste: tokens.colores.celeste.hex,
} as const;

/**
 * Señales de estado del panel que no están en el libro (D47): solo para marcar «rehaciendo» o
 * «vencido» (ámbar) y «error» (rojo), siempre con su palabra al lado. Nunca en piezas.
 */
export const SENAL_ESTADO = {
  ambar: '#E8A317',
  rojo: '#D64545',
} as const;

/** Mezcla dos colores hex: p = cuánto del primero (0 a 1). */
export function mezclar(a: string, b: string, p: number): string {
  const canales = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [canales(a), canales(b)];
  return `#${x.map((c, i) => Math.round(c * p + y[i] * (1 - p)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/**
 * Tintas del panel hechas con el negro del libro sobre blanco (D92): texto secundario (7:1 de
 * contraste) y estados apagados (borrador, descartada, en espera). No se usan en piezas.
 */
export const TINTA = {
  secundaria: mezclar(COLOR.negro, COLOR.blanco, 0.72),
  apagada: mezclar(COLOR.negro, COLOR.blanco, 0.45),
} as const;

/** Familias de letra: Fredoka para títulos (en mayúsculas) y DM Sans para textos. */
export const LETRA = {
  titulos: tokens.tipografia.titulos.familia,
  textos: tokens.tipografia.textos.familia,
} as const;

/** Tamaños de cada formato de red, en px [ancho, alto]. */
export const FORMATOS = tokens.formatos_redes as unknown as Record<string, [number, number]>;
