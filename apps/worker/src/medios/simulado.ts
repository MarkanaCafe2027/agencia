// Proveedor simulado (Paso 8.1, MEDIOS_MODO=simulado): imágenes y videos sin costo para construir
// y probar en local. La imagen lleva los colores de tokens.json, la referencia (si la hay), el
// prompt escrito y la marca de agua SIMULADO; el video es esa imagen con un acercamiento lento.

import { COLOR } from '@agencia/estilo';
import { ancho, fuente, partir, trazo } from '../plantillas/letras.js';
import { ajustarImagen, componer, rect, svg } from '../plantillas/lienzo.js';
import { clipConAcercamiento } from './ffmpeg.js';
import { MAX_SEGUNDOS_VIDEO, PX, type GeneradorMedios, type MedioGenerado, type PedidoMedio } from './tipos.js';

const M = 72;

/** Cambia por «?» lo que DM Sans no puede escribir (un prompt puede traer cualquier cosa). */
function escribible(texto: string): string {
  const f = fuente('texto');
  return [...texto.replace(/\s+/g, ' ').trim()].map((c) => (c === ' ' || f.charToGlyphIndex(c) ? c : '?')).join('');
}

/** Como mucho `max` líneas; si sobra texto, la última termina en «…». */
function lineasDelPrompt(prompt: string, tamano: number, anchoMax: number, max: number): string[] {
  const lineas = partir(escribible(prompt) || '(sin prompt)', 'texto', tamano, anchoMax);
  if (lineas.length <= max) return lineas;
  const cortadas = lineas.slice(0, max);
  let ultima = cortadas[max - 1];
  while (ultima && ancho(`${ultima} …`, 'texto', tamano) > anchoMax) ultima = ultima.split(' ').slice(0, -1).join(' ');
  cortadas[max - 1] = `${ultima} …`;
  return cortadas;
}

export async function imagenSimulada(p: Pick<PedidoMedio, 'prompt' | 'formato' | 'referencia'>): Promise<Buffer> {
  const [W, H] = PX[p.formato];
  const capas = [];
  const zonaReferencia = { x: M, y: M, ancho: W - 2 * M, alto: Math.round(H * 0.55) };
  if (p.referencia) {
    const r = await ajustarImagen(p.referencia.bytes, zonaReferencia.ancho, zonaReferencia.alto, { modo: 'contener', fondo: COLOR.blanco, radio: 32 });
    capas.push({ imagen: r.imagen, x: zonaReferencia.x + (zonaReferencia.ancho - r.ancho) / 2, y: zonaReferencia.y + (zonaReferencia.alto - r.alto) / 2 });
  }
  const trazos: string[] = [];
  if (!p.referencia) trazos.push(rect(zonaReferencia, COLOR.blanco, 32));
  const tamano = 30;
  const lineas = lineasDelPrompt(p.prompt, tamano, W - 2 * M, Math.floor((H - zonaReferencia.alto - 3 * M) / (tamano * 1.35)));
  lineas.forEach((l, i) =>
    trazos.push(trazo({ texto: l, letra: 'texto', tamano, x: M, y: zonaReferencia.y + zonaReferencia.alto + 64 + i * tamano * 1.35, color: COLOR.negro, sobre: COLOR.mentaClaro })),
  );
  // Marca de agua en diagonal, por encima de todo, para que nadie la confunda con una real.
  const agua = trazo({ texto: 'SIMULADO', letra: 'titulo', tamano: 180, x: W / 2, y: H / 2 + 60, color: COLOR.negro, sobre: COLOR.mentaClaro, alinear: 'centro' });
  return componer(W, H, COLOR.mentaClaro, [
    svg(W, H, trazos),
    ...capas,
    svg(W, H, [`<g opacity="0.22" transform="rotate(-30 ${W / 2} ${H / 2})">${agua}</g>`]),
  ]);
}

export function generadorSimulado(): GeneradorMedios {
  return {
    async generar(p: PedidoMedio): Promise<MedioGenerado> {
      const imagen = await imagenSimulada(p);
      if (p.tipo === 'imagen') return { bytes: imagen, mime: 'image/jpeg', costoUsd: 0 };
      const [W, H] = PX[p.formato];
      const segundos = Math.min(Math.max(p.segundos ?? 5, 1), MAX_SEGUNDOS_VIDEO);
      return { bytes: await clipConAcercamiento(imagen, W, H, segundos), mime: 'video/mp4', costoUsd: 0 };
    },
  };
}
