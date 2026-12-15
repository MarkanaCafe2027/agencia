// Kling por FAL (subpaso 13.8): imágenes y video. FAL trabaja con una cola: se manda el pedido,
// se consulta `status_url` hasta COMPLETED y se lee el resultado en `response_url`. No hace falta
// cuenta en Kling: la clave es la de FAL (markana-fal-key).

import { ajustarImagen, ajustarVideoAFormato, NEGATIVO_MARCA, prepararReferencia } from './normalizar.js';
import { claveDe, descargar, MAX_IMAGEN, MAX_VIDEO, pedirJson, sondear, type EntornoMedios } from './http.js';
import { ErrorMedios, type DatosProveedor, type FormatoMedio, type GeneradorMedios, type PedidoMedio } from './tipos.js';

const COLA = 'https://queue.fal.run';

/** El 4:5 se pide en 3:4 (imagen) o 1:1 (video, que solo hace 16:9, 9:16 y 1:1) y se recorta. */
const ASPECTO_IMAGEN: Record<FormatoMedio, string> = { '1:1': '1:1', '4:5': '3:4', '9:16': '9:16' };
const ASPECTO_VIDEO: Record<FormatoMedio, string> = { '1:1': '1:1', '4:5': '1:1', '9:16': '9:16' };

/** Kling cobra clips de 5 o 10 segundos. */
export function segundosKling(segundos: number): 5 | 10 {
  return segundos <= 5 ? 5 : 10;
}

function esDeFal(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'fal.run' || u.hostname.endsWith('.fal.run'));
  } catch {
    return false;
  }
}

interface Cola {
  request_id?: string;
  status_url?: string;
  response_url?: string;
}

async function enCola(entorno: EntornoMedios, p: DatosProveedor, clave: string, tipo: 'imagen' | 'video', entrada: Record<string, unknown>): Promise<any> {
  const quien = p.nombre;
  const cabeceras = { authorization: `Key ${clave}`, 'content-type': 'application/json', accept: 'application/json' };
  const cola = await pedirJson<Cola>(entorno, `${COLA}/${p.modelo}`, { method: 'POST', headers: cabeceras, body: JSON.stringify(entrada), secretos: [clave], quien });
  if (!cola.status_url || !cola.response_url || !esDeFal(cola.status_url) || !esDeFal(cola.response_url)) {
    throw new ErrorMedios('FALLO', `${quien} no devolvió las direcciones de la cola`);
  }
  await sondear(entorno, tipo, quien, async () => {
    const e = await pedirJson<{ status?: string; error?: string }>(entorno, cola.status_url!, { headers: cabeceras, secretos: [clave], quien });
    if (e.status === 'COMPLETED') return true;
    if (e.status && !['IN_QUEUE', 'IN_PROGRESS'].includes(e.status)) throw new ErrorMedios('FALLO', `${quien}: el trabajo falló (${e.error ?? e.status})`);
    return undefined;
  });
  return pedirJson(entorno, cola.response_url, { headers: cabeceras, secretos: [clave], quien });
}

export function klingImagen(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const clave = claveDe(p.secreto, entorno.env, p.nombre);
  return {
    async generar(pedido: PedidoMedio) {
      const entrada: Record<string, unknown> = { prompt: pedido.prompt, aspect_ratio: ASPECTO_IMAGEN[pedido.formato], num_images: 1, output_format: 'jpeg' };
      if (pedido.referencia) entrada.image_url = (await prepararReferencia(pedido.referencia)).dataUri;
      const r = await enCola(entorno, p, clave, 'imagen', entrada);
      const url: string | undefined = r?.images?.[0]?.url;
      if (!url) throw new ErrorMedios('FALLO', `${p.nombre} terminó sin imagen`);
      const bytes = await descargar(entorno, url, p.nombre, MAX_IMAGEN);
      return { bytes: await ajustarImagen(bytes, pedido.formato), mime: 'image/jpeg', costoUsd: p.costoUnidad ?? 0 };
    },
  };
}

export function klingVideo(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const clave = claveDe(p.secreto, entorno.env, p.nombre);
  return {
    segundosCobrados: segundosKling,
    async generar(pedido: PedidoMedio) {
      const segundos = pedido.segundos ?? 5;
      const duracion = segundosKling(segundos);
      const entrada: Record<string, unknown> = {
        prompt: pedido.prompt,
        duration: String(duracion),
        aspect_ratio: ASPECTO_VIDEO[pedido.formato],
        negative_prompt: NEGATIVO_MARCA,
      };
      // Con referencia se anima la foto (image-to-video); el ID del modelo debe ser de ese tipo.
      if (pedido.referencia) entrada.image_url = (await prepararReferencia(pedido.referencia)).dataUri;
      const r = await enCola(entorno, p, clave, 'video', entrada);
      const url: string | undefined = r?.video?.url;
      if (!url) throw new ErrorMedios('FALLO', `${p.nombre} terminó sin video`);
      const bytes = await descargar(entorno, url, p.nombre, MAX_VIDEO);
      return { bytes: await ajustarVideoAFormato(bytes, pedido.formato, segundos), mime: 'video/mp4', costoUsd: (p.costoUnidad ?? 0) * duracion };
    },
  };
}
