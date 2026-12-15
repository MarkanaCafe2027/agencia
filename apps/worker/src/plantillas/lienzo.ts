// Armado de cada imagen con sharp (E1b): capas de SVG (fondos, formas y texto en trazos) e
// imágenes (fotos, patrón y logo), una encima de otra y en orden.

import sharp from 'sharp';
import { COLOR } from '@agencia/estilo';

export type Capa =
  | { svg: string }
  | { imagen: Buffer; x: number; y: number };

export interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/** Un SVG del tamaño de la imagen con estos elementos dentro. */
export function svg(ancho: number, alto: number, cuerpo: string[]): Capa {
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">${cuerpo.join('')}</svg>` };
}

export function rect(c: Caja, color: string, radio = 0): string {
  return `<rect x="${c.x}" y="${c.y}" width="${c.ancho}" height="${c.alto}" rx="${radio}" fill="${color}"/>`;
}

export function bordePildora(c: Caja, color: string, grosor: number): string {
  const m = grosor / 2;
  return `<rect x="${c.x + m}" y="${c.y + m}" width="${c.ancho - grosor}" height="${c.alto - grosor}" rx="${(c.alto - grosor) / 2}" fill="none" stroke="${color}" stroke-width="${grosor}"/>`;
}

/** Estrella de 5 puntas inscrita en un círculo de radio r. */
export function estrella(cx: number, cy: number, r: number, color: string): string {
  const puntos = Array.from({ length: 10 }, (_, i) => {
    const radio = i % 2 === 0 ? r : r * 0.45;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(cx + radio * Math.cos(ang)).toFixed(2)},${(cy + radio * Math.sin(ang)).toFixed(2)}`;
  });
  return `<polygon points="${puntos.join(' ')}" fill="${color}"/>`;
}

/**
 * Ajusta una imagen a una caja. `cubrir` llena la caja recortando lo que sobra (fotos y patrón);
 * `contener` la mete entera sin deformarla (el logo: nunca se estira ni se aplasta).
 * Lo transparente se rellena con `fondo` si se da; `radio` redondea las esquinas.
 */
export async function ajustarImagen(
  origen: Buffer,
  ancho: number,
  alto: number,
  o: { modo: 'cubrir' | 'contener'; fondo?: string; radio?: number },
): Promise<{ imagen: Buffer; ancho: number; alto: number }> {
  ancho = Math.round(ancho);
  alto = Math.round(alto);
  let img = sharp(origen).rotate();
  if (o.modo === 'cubrir') {
    img = img.resize(ancho, alto, { fit: 'cover', position: 'centre' });
  } else {
    img = img.resize(ancho, alto, { fit: 'inside' });
  }
  if (o.fondo) img = img.flatten({ background: o.fondo });
  let { data, info } = await img.png().toBuffer({ resolveWithObject: true });
  if (o.radio) {
    const mascara = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}"><rect width="${info.width}" height="${info.height}" rx="${o.radio}" fill="${COLOR.blanco}"/></svg>`,
    );
    data = await sharp(data).ensureAlpha().composite([{ input: mascara, blend: 'dest-in' }]).png().toBuffer();
  }
  return { imagen: data, ancho: info.width, alto: info.height };
}

/** Une las capas sobre un fondo de color y entrega un JPEG listo para publicar. */
export async function componer(ancho: number, alto: number, fondo: string, capas: Capa[]): Promise<Buffer> {
  const entradas = capas.map((c) =>
    'svg' in c ? { input: Buffer.from(c.svg), left: 0, top: 0 } : { input: c.imagen, left: Math.round(c.x), top: Math.round(c.y) },
  );
  // sharp junta varias capas en una sola pasada, en orden.
  const plano = await sharp({ create: { width: ancho, height: alto, channels: 4, background: fondo } })
    .composite(entradas)
    .png()
    .toBuffer();
  return sharp(plano)
    .flatten({ background: fondo })
    .jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true })
    .toBuffer(); // sin metadatos: una foto subida nunca lleva su ubicación a la red
}
