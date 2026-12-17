// Lo que entra y sale de los proveedores reales (E2b). Cada proveedor devuelve tamaños y formatos
// distintos; aquí todo queda igual que el simulado: JPEG del tamaño exacto del formato (sin
// metadatos) o MP4 H.264 sin audio. La referencia se manda como PNG de 1536 px como mucho.

import { COLOR } from '@agencia/estilo';
import sharp from 'sharp';
import { ajustarVideo } from './ffmpeg.js';
import { PX, type FormatoMedio, type Referencia } from './tipos.js';

export async function ajustarImagen(bytes: Buffer, formato: FormatoMedio): Promise<Buffer> {
  const [w, h] = PX[formato];
  return sharp(bytes).rotate().resize(w, h, { fit: 'cover', position: 'centre' }).flatten({ background: COLOR.blanco }).jpeg({ quality: 90 }).toBuffer();
}

export function ajustarVideoAFormato(video: Buffer, formato: FormatoMedio, segundos: number): Promise<Buffer> {
  const [w, h] = PX[formato];
  return ajustarVideo(video, w, h, segundos);
}

export interface ReferenciaLista {
  base64: string;
  mime: 'image/png';
  dataUri: string;
}

export async function prepararReferencia(ref: Referencia, lado = 1536): Promise<ReferenciaLista> {
  const png = await sharp(ref.bytes).rotate().resize(lado, lado, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  const base64 = png.toString('base64');
  return { base64, mime: 'image/png', dataUri: `data:image/png;base64,${base64}` };
}

/**
 * La foto inicial de un video que sale con la proporción de su foto (Kling 4, Seedance y Kling 3.0
 * en Higgsfield, D173 y D175): recortada al formato de la pieza con 1536 px de lado mayor (864x1536
 * en 9:16), sin transparencia (sobre blanco). PNG.
 */
export async function cuadroAlFormato(bytes: Buffer, formato: FormatoMedio): Promise<Buffer> {
  const [w, h] = PX[formato];
  const escala = 1536 / Math.max(w, h);
  return sharp(bytes)
    .rotate()
    .resize(Math.round(w * escala), Math.round(h * escala), { fit: 'cover', position: sharp.strategy.attention })
    .flatten({ background: COLOR.blanco })
    .png()
    .toBuffer();
}

/**
 * Lo que la marca nunca quiere ver (CLAUDE.md, «Imagen»). Va como prompt negativo en los
 * proveedores que lo aceptan (Veo y Kling video).
 */
export const NEGATIVO_MARCA =
  'text, logo, watermark, faces, people in foreground, night, flash, heavy filters, sepia, vintage, brown tones, earth tones, cluttered background, blurry, distorted';
