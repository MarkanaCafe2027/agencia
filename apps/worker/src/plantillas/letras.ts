// Letras de las plantillas (E1b, D96): Fredoka y DM Sans de Google Fonts (licencia SIL OFL),
// tomadas de los paquetes @fontsource. El texto se convierte en trazos con opentype.js, así la
// imagen no depende de las letras instaladas en la computadora o en la nube.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import { COLOR } from '@agencia/estilo';

export class ErrorPlantilla extends Error {
  constructor(public codigo: string, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorPlantilla';
  }
}

const ARCHIVOS = {
  titulo: '@fontsource/fredoka/files/fredoka-latin-600-normal.woff', // Fredoka SemiBold
  tituloMedio: '@fontsource/fredoka/files/fredoka-latin-500-normal.woff', // Fredoka Medium
  texto: '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff', // DM Sans Regular
  textoMedio: '@fontsource/dm-sans/files/dm-sans-latin-500-normal.woff', // DM Sans Medium
} as const;

export type Letra = keyof typeof ARCHIVOS;

const cache = new Map<Letra, opentype.Font>();

export function fuente(letra: Letra): opentype.Font {
  let f = cache.get(letra);
  if (!f) {
    const b = readFileSync(fileURLToPath(import.meta.resolve(ARCHIVOS[letra])));
    f = opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    cache.set(letra, f);
  }
  return f;
}

/** Fredoka va siempre en mayúsculas (libro de marca). */
export function preparar(texto: string, letra: Letra): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return letra.startsWith('titulo') ? limpio.toLocaleUpperCase('es-PE') : limpio;
}

/** Falla si un carácter no está en la letra (un emoji, por ejemplo): nunca sale un cuadrito. */
export function revisarCaracteres(texto: string, letra: Letra): void {
  const f = fuente(letra);
  for (const c of texto) {
    if (/\s/.test(c)) continue;
    if (f.charToGlyphIndex(c) === 0) {
      throw new ErrorPlantilla('CARACTER_NO_SOPORTADO', `«${c}» no se puede escribir con la letra de la plantilla`);
    }
  }
}

export function ancho(texto: string, letra: Letra, tamano: number): number {
  return fuente(letra).getAdvanceWidth(texto, tamano);
}

/** Parte un texto en líneas de hasta `anchoMax` px, palabra por palabra. */
export function partir(texto: string, letra: Letra, tamano: number, anchoMax: number): string[] {
  const lineas: string[] = [];
  let actual = '';
  for (const palabra of texto.split(' ')) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (!actual || ancho(prueba, letra, tamano) <= anchoMax) actual = prueba;
    else {
      lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

export interface Ajuste {
  letra: Letra;
  anchoMax: number;
  maxLineas: number;
  tamanoMax: number;
  tamanoMin: number;
  /** Qué es, para el mensaje de error («el título», «la frase»). */
  que: string;
}

/**
 * Busca el tamaño más grande (de 2 en 2 px) en que el texto entra en `maxLineas` líneas.
 * Si ni con el mínimo entra, falla: la plantilla nunca corta ni encoge el texto de más.
 */
export function ajustar(texto: string, a: Ajuste): { lineas: string[]; tamano: number } {
  const t = preparar(texto, a.letra);
  if (!t) throw new ErrorPlantilla('TEXTO_VACIO', `Falta ${a.que}`);
  revisarCaracteres(t, a.letra);
  for (let tamano = a.tamanoMax; tamano >= a.tamanoMin; tamano -= 2) {
    const lineas = partir(t, a.letra, tamano, a.anchoMax);
    if (lineas.length <= a.maxLineas && lineas.every((l) => ancho(l, a.letra, tamano) <= a.anchoMax)) {
      return { lineas, tamano };
    }
  }
  throw new ErrorPlantilla('TEXTO_LARGO', `${a.que[0].toUpperCase()}${a.que.slice(1)} no entra en ${a.maxLineas} ${a.maxLineas === 1 ? 'línea' : 'líneas'}: acórtalo`);
}

/**
 * Pares de color de texto y fondo permitidos (tokens.json, «combinaciones_si», más negro y
 * blanco entre sí). El menta y el menta claro nunca van como texto: no están en ningún par.
 */
const PARES: ReadonlyArray<readonly [string, string]> = [
  [COLOR.negro, COLOR.verdeMarkana],
  [COLOR.verdeOscuro, COLOR.blanco],
  [COLOR.negro, COLOR.mentaClaro],
  [COLOR.negro, COLOR.celeste],
  [COLOR.verdeMarkana, COLOR.negro],
  [COLOR.blanco, COLOR.verdeOscuro],
  [COLOR.negro, COLOR.blanco],
  [COLOR.blanco, COLOR.negro],
];

export function parPermitido(texto: string, fondo: string): boolean {
  return PARES.some(([t, f]) => t === texto && f === fondo);
}

export interface Trazo {
  texto: string;
  letra: Letra;
  tamano: number;
  /** x según `alinear`; y es la línea base. */
  x: number;
  y: number;
  color: string;
  /** Color de lo que hay detrás del texto: se valida el par. */
  sobre: string;
  alinear?: 'izquierda' | 'centro' | 'derecha';
}

/** Un texto ya preparado convertido en un <path> de SVG. */
export function trazo(t: Trazo): string {
  if (!parPermitido(t.color, t.sobre)) {
    throw new ErrorPlantilla('COLOR_NO_PERMITIDO', `Texto ${t.color} sobre ${t.sobre} no está en las combinaciones del libro de marca`);
  }
  revisarCaracteres(t.texto, t.letra);
  const w = ancho(t.texto, t.letra, t.tamano);
  const x = t.alinear === 'centro' ? t.x - w / 2 : t.alinear === 'derecha' ? t.x - w : t.x;
  const d = fuente(t.letra).getPath(t.texto, x, t.y, t.tamano).toPathData(2);
  return `<path d="${d}" fill="${t.color}"/>`;
}

/** Alto de las mayúsculas de una letra a un tamaño (para centrar texto en botones y píldoras). */
export function altoMayuscula(letra: Letra, tamano: number): number {
  const f = fuente(letra);
  const os2 = f.tables.os2 as { sCapHeight?: number } | undefined;
  return ((os2?.sCapHeight ?? f.unitsPerEm * 0.7) / f.unitsPerEm) * tamano;
}
