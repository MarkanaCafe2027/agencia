// Cierre del video (skill del Editor de video, D131): 1,5 s con el logo y el llamado a la acción.
// El skill pide «logo y ubicación u horario», pero Markana no tiene local ni horario (reglas de
// marca): va el logo círculo sobre blanco y el CTA en Fredoka mayúscula verde oscuro.

import { COLOR } from '@agencia/estilo';
import { ajustarImagen, componer, svg, type Capa } from '../plantillas/lienzo.js';
import { ajustar, altoMayuscula, trazo } from '../plantillas/letras.js';
import { LOGOS, type LeerArchivo } from '../plantillas/recursos.js';

export const SEGUNDOS_CIERRE = 1.5;
export const CTAS = ['Arma tu evento', 'Reserva tu fecha', 'Escríbenos por WhatsApp'] as const;
export const CTA_POR_DEFECTO = 'Escríbenos por WhatsApp';

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** El CTA del cierre: uno de los tres de la marca si el guion trae alguno; si no, el de WhatsApp. */
export function ctaDeCierre(texto: unknown): string {
  const t = typeof texto === 'string' ? sinTildes(texto) : '';
  return CTAS.find((c) => t.includes(sinTildes(c))) ?? CTA_POR_DEFECTO;
}

/**
 * Imagen JPEG del cierre. Si el logo no está en el bucket (aún sin `referencias:subir`), sale
 * solo el CTA y se avisa con `sinLogo`: el logo nunca se dibuja ni se inventa.
 */
export async function imagenDeCierre(leer: LeerArchivo, ancho: number, alto: number, cta: string): Promise<{ imagen: Buffer; sinLogo: boolean }> {
  const capas: Capa[] = [];
  let sinLogo = false;
  const lado = Math.round(Math.min(ancho, alto) * 0.42);
  const yLogo = Math.round(alto * 0.5 - lado * 0.75);
  try {
    const logo = await ajustarImagen(await leer(LOGOS.circulo), lado, lado, { modo: 'contener' });
    capas.push({ imagen: logo.imagen, x: (ancho - logo.ancho) / 2, y: yLogo + (lado - logo.alto) / 2 });
  } catch {
    sinLogo = true;
  }
  const { lineas, tamano } = ajustar(cta, {
    letra: 'titulo', anchoMax: ancho * 0.84, maxLineas: 2, tamanoMax: Math.round(ancho * 0.075), tamanoMin: Math.round(ancho * 0.04), que: 'el llamado a la acción',
  });
  const interlinea = tamano * 1.15;
  const base = sinLogo ? alto / 2 - ((lineas.length - 1) * interlinea) / 2 + altoMayuscula('titulo', tamano) / 2 : yLogo + lado + tamano * 1.6;
  capas.push(
    svg(ancho, alto, lineas.map((l, i) =>
      trazo({ texto: l, letra: 'titulo', tamano, x: ancho / 2, y: base + i * interlinea, color: COLOR.verdeOscuro, sobre: COLOR.blanco, alinear: 'centro' }),
    )),
  );
  return { imagen: await componer(ancho, alto, COLOR.blanco, capas), sinLogo };
}
